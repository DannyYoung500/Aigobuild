import { sanitizeFilePath } from './fileParser.ts';

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i++) {
  let c = i;
  for (let j = 0; j < 8; j++) {
    c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

export function crc32(bytes: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < bytes.length; i++) {
    crc = CRC32_TABLE[(crc ^ bytes[i]) & 0xff] ^ (crc >>> 8);
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function writeU16(buf: Uint8Array, offset: number, value: number) {
  buf[offset] = value & 0xff;
  buf[offset + 1] = (value >>> 8) & 0xff;
}

function writeU32(buf: Uint8Array, offset: number, value: number) {
  buf[offset] = value & 0xff;
  buf[offset + 1] = (value >>> 8) & 0xff;
  buf[offset + 2] = (value >>> 16) & 0xff;
  buf[offset + 3] = (value >>> 24) & 0xff;
}

/**
 * Pure zero-dependency ZIP archive generator (STORE method, UTF-8 filenames).
 * Safe against path traversal via sanitizeFilePath.
 */
export function buildZipArchive(files: Array<{ path: string; content: string }>): Uint8Array {
  const encoder = new TextEncoder();
  const entries: Array<{ name: Uint8Array; data: Uint8Array; crc: number; offset: number }> = [];
  const localParts: Uint8Array[] = [];
  let offset = 0;

  for (const file of files) {
    const safePath = sanitizeFilePath(file.path);
    if (!safePath) continue;
    const nameBytes = encoder.encode(safePath);
    const dataBytes = encoder.encode(file.content);
    const checksum = crc32(dataBytes);

    const header = new Uint8Array(30 + nameBytes.length);
    writeU32(header, 0, 0x04034b50); // Local file header signature
    writeU16(header, 4, 20); // Version needed
    writeU16(header, 6, 0x0800); // UTF-8 flag
    writeU16(header, 8, 0); // Method: STORE
    writeU16(header, 10, 0); // Mod time
    writeU16(header, 12, 0); // Mod date
    writeU32(header, 14, checksum);
    writeU32(header, 18, dataBytes.length);
    writeU32(header, 22, dataBytes.length);
    writeU16(header, 26, nameBytes.length);
    writeU16(header, 28, 0); // Extra length
    header.set(nameBytes, 30);

    entries.push({ name: nameBytes, data: dataBytes, crc: checksum, offset });
    localParts.push(header, dataBytes);
    offset += header.length + dataBytes.length;
  }

  const centralParts: Uint8Array[] = [];
  let centralSize = 0;

  for (const entry of entries) {
    const ch = new Uint8Array(46 + entry.name.length);
    writeU32(ch, 0, 0x02014b50); // Central dir signature
    writeU16(ch, 4, 20); // Version made by
    writeU16(ch, 6, 20); // Version needed
    writeU16(ch, 8, 0x0800); // UTF-8 flag
    writeU16(ch, 10, 0); // Method: STORE
    writeU16(ch, 12, 0);
    writeU16(ch, 14, 0);
    writeU32(ch, 16, entry.crc);
    writeU32(ch, 20, entry.data.length);
    writeU32(ch, 24, entry.data.length);
    writeU16(ch, 28, entry.name.length);
    writeU16(ch, 30, 0);
    writeU16(ch, 32, 0);
    writeU16(ch, 34, 0);
    writeU16(ch, 36, 0);
    writeU32(ch, 38, 0);
    writeU32(ch, 42, entry.offset);
    ch.set(entry.name, 46);

    centralParts.push(ch);
    centralSize += ch.length;
  }

  const end = new Uint8Array(22);
  writeU32(end, 0, 0x06054b50); // End of central directory
  writeU16(end, 4, 0);
  writeU16(end, 6, 0);
  writeU16(end, 8, entries.length);
  writeU16(end, 10, entries.length);
  writeU32(end, 12, centralSize);
  writeU32(end, 16, offset);
  writeU16(end, 20, 0);

  const totalSize = offset + centralSize + end.length;
  const output = new Uint8Array(totalSize);
  let cursor = 0;
  for (const p of localParts) {
    output.set(p, cursor);
    cursor += p.length;
  }
  for (const c of centralParts) {
    output.set(c, cursor);
    cursor += c.length;
  }
  output.set(end, cursor);
  return output;
}

export function downloadProjectZip(projectName: string, files: Array<{ path: string; content: string }>): void {
  const bytes = buildZipArchive(files);
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  const blob = new Blob([copy], { type: 'application/zip' });
  const url = URL.createObjectURL(blob);
  const slug = projectName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'aigobuild-project';
  const a = document.createElement('a');
  a.href = url;
  a.download = `${slug}.zip`;
  a.click();
  URL.revokeObjectURL(url);
}
