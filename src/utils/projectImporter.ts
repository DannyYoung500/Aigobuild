import { detectLanguage, encodeFileId, sanitizeFilePath } from './fileParser';
import type { ProjectFile } from '../types';

const SKIP_SEGMENTS = new Set(['node_modules', '.git', 'dist', 'build', '.next', '__MACOSX']);
const TEXT_EXTENSIONS = new Set([
  'html',
  'htm',
  'css',
  'scss',
  'js',
  'mjs',
  'cjs',
  'ts',
  'tsx',
  'jsx',
  'json',
  'md',
  'txt',
  'svg',
  'xml',
  'yml',
  'yaml',
  'sql',
  'env',
  'example',
]);

const MAX_IMPORT_FILES = 80;
const MAX_FILE_BYTES = 512 * 1024;

export interface ImportedFileSummary {
  files: ProjectFile[];
  skipped: string[];
  totalBytes: number;
}

export function shouldImportPath(rawPath: string): string | null {
  const cleaned = sanitizeFilePath(rawPath.replace(/\\/g, '/'));
  if (!cleaned) return null;
  const parts = cleaned.split('/');
  if (parts.some((seg) => SKIP_SEGMENTS.has(seg))) return null;
  const ext = cleaned.includes('.') ? cleaned.split('.').pop()?.toLowerCase() ?? '' : '';
  if (ext && !TEXT_EXTENSIONS.has(ext)) return null;
  return cleaned;
}

function readU16(view: DataView, offset: number): number {
  return view.getUint16(offset, true);
}

function readU32(view: DataView, offset: number): number {
  return view.getUint32(offset, true);
}

async function inflateRawBytes(compressed: Uint8Array): Promise<Uint8Array> {
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Deflate ZIP decompression is not supported in this runtime.');
  }
  const copy = new Uint8Array(compressed.byteLength);
  copy.set(compressed);
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  await writer.write(copy);
  await writer.close();
  const reader = ds.readable.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    total += value.byteLength;
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) {
    out.set(c, pos);
    pos += c.byteLength;
  }
  return out;
}

/**
 * Pure zero-dependency ZIP archive importer supporting STORE (0) and DEFLATE (8).
 * Safely rejects traversal paths and caps file count and individual sizes.
 */
export async function importFilesFromZipBytes(zipBytes: Uint8Array): Promise<ImportedFileSummary> {
  const view = new DataView(zipBytes.buffer, zipBytes.byteOffset, zipBytes.byteLength);
  const decoder = new TextDecoder('utf-8');
  const files: ProjectFile[] = [];
  const skipped: string[] = [];
  let totalBytes = 0;

  // Locate End of Central Directory (0x06054b50)
  let eocdOffset = -1;
  const minOffset = Math.max(0, zipBytes.byteLength - 65_557);
  for (let i = zipBytes.byteLength - 22; i >= minOffset; i--) {
    if (readU32(view, i) === 0x06054b50) {
      eocdOffset = i;
      break;
    }
  }
  if (eocdOffset === -1) {
    throw new Error('Invalid ZIP file: end-of-central-directory marker not found.');
  }

  const totalEntries = readU16(view, eocdOffset + 10);
  const centralDirOffset = readU32(view, eocdOffset + 16);

  let cursor = centralDirOffset;
  const entryList: Array<{
    name: string;
    method: number;
    compressedSize: number;
    uncompressedSize: number;
    localOffset: number;
  }> = [];

  for (let i = 0; i < totalEntries && cursor + 46 <= zipBytes.byteLength; i++) {
    if (readU32(view, cursor) !== 0x02014b50) break;
    const method = readU16(view, cursor + 10);
    const compressedSize = readU32(view, cursor + 20);
    const uncompressedSize = readU32(view, cursor + 24);
    const nameLen = readU16(view, cursor + 28);
    const extraLen = readU16(view, cursor + 30);
    const commentLen = readU16(view, cursor + 32);
    const localOffset = readU32(view, cursor + 42);
    const rawName = decoder.decode(zipBytes.subarray(cursor + 46, cursor + 46 + nameLen));
    cursor += 46 + nameLen + extraLen + commentLen;
    if (rawName.endsWith('/')) continue;
    entryList.push({ name: rawName, method, compressedSize, uncompressedSize, localOffset });
  }

  // Strip a single common top-level wrapper folder (GitHub ZIP exports wrap in repo-main/)
  const firstSegments = new Set(
    entryList.map((e) => (e.name.includes('/') ? e.name.split('/')[0] : '')).filter(Boolean)
  );
  const stripRoot =
    firstSegments.size === 1 &&
    entryList.length > 0 &&
    entryList.every((e) => e.name.startsWith(`${[...firstSegments][0]}/`))
      ? `${[...firstSegments][0]}/`
      : '';

  for (const entry of entryList) {
    const relName = stripRoot ? entry.name.slice(stripRoot.length) : entry.name;
    const safePath = shouldImportPath(relName);
    if (!safePath) {
      skipped.push(entry.name);
      continue;
    }
    if (files.length >= MAX_IMPORT_FILES) {
      skipped.push(entry.name);
      continue;
    }
    if (entry.uncompressedSize > MAX_FILE_BYTES) {
      skipped.push(`${safePath} (too large)`);
      continue;
    }
    if (entry.localOffset + 30 > zipBytes.byteLength) {
      skipped.push(safePath);
      continue;
    }
    const localNameLen = readU16(view, entry.localOffset + 26);
    const localExtraLen = readU16(view, entry.localOffset + 28);
    const dataStart = entry.localOffset + 30 + localNameLen + localExtraLen;
    const rawPayload = zipBytes.subarray(dataStart, dataStart + entry.compressedSize);

    let unpacked: Uint8Array;
    if (entry.method === 0) {
      unpacked = rawPayload;
    } else if (entry.method === 8) {
      unpacked = await inflateRawBytes(rawPayload);
    } else {
      skipped.push(`${safePath} (unsupported compression)`);
      continue;
    }

    const content = decoder.decode(unpacked);
    totalBytes += unpacked.byteLength;
    files.push({
      id: encodeFileId(safePath),
      path: safePath,
      language: detectLanguage(safePath),
      content,
      updatedAt: Date.now(),
    });
  }

  return {
    files: files.sort((a, b) => a.path.localeCompare(b.path)),
    skipped,
    totalBytes,
  };
}

export function buildProjectFilesFromRawHtml(rawHtml: string, fileName = 'index.html'): ProjectFile[] {
  const safePath = sanitizeFilePath(fileName) || 'index.html';
  const trimmed = rawHtml.trim();
  const hasDoc = /<html\b/i.test(trimmed) || /<!doctype/i.test(trimmed);
  const content = hasDoc
    ? trimmed
    : `<!doctype html>\n<html lang="en">\n<head>\n  <meta charset="utf-8">\n  <meta name="viewport" content="width=device-width, initial-scale=1">\n  <title>Imported Site</title>\n</head>\n<body>\n${trimmed}\n</body>\n</html>`;

  return [
    {
      id: encodeFileId(safePath),
      path: safePath,
      language: 'html',
      content,
      updatedAt: Date.now(),
    },
  ];
}
