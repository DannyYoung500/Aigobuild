import type { BuildCheckIssue, ProjectFile } from '../types';

export interface ParsedFileBlock {
  path: string;
  content: string;
  language: string;
}

export interface ParsedAiResponse {
  summary: string;
  files: ParsedFileBlock[];
  hasIncompleteFileBlock: boolean;
}

const FILE_BLOCK_REGEX = /<<<FILE\s+path="([^"]+)">>>\r?\n?([\s\S]*?)<<<END_FILE>>>/g;
const OPEN_FILE_MARKER = /<<<FILE\s+path="([^"]+)">>>/;

export function sanitizeFilePath(rawPath: string): string | null {
  const cleaned = rawPath
    .trim()
    .replace(/\\/g, '/')
    .replace(/^\.\/+/, '')
    .replace(/^\/+/, '');

  if (!cleaned || cleaned.length > 200) return null;
  if (cleaned.includes('..') || cleaned.includes('\0')) return null;
  if (!/^[a-zA-Z0-9._\-/]+$/.test(cleaned)) return null;
  return cleaned;
}

export function detectLanguage(filePath: string): string {
  const ext = filePath.split('.').pop()?.toLowerCase() ?? '';
  switch (ext) {
    case 'html':
    case 'htm':
      return 'html';
    case 'css':
      return 'css';
    case 'js':
    case 'mjs':
    case 'cjs':
      return 'javascript';
    case 'jsx':
      return 'jsx';
    case 'ts':
    case 'mts':
      return 'typescript';
    case 'tsx':
      return 'tsx';
    case 'json':
      return 'json';
    case 'md':
      return 'markdown';
    case 'svg':
      return 'xml';
    default:
      return 'plaintext';
  }
}

export function encodeFileId(filePath: string): string {
  const safe = sanitizeFilePath(filePath) ?? 'file';
  const slug = safe.replace(/[^a-zA-Z0-9]/g, '_');
  let hash = 0;
  for (let i = 0; i < safe.length; i++) {
    hash = ((hash << 5) - hash + safe.charCodeAt(i)) | 0;
  }
  const suffix = Math.abs(hash).toString(36);
  const trimmed = slug.slice(0, 96);
  return `f_${trimmed}_${suffix}`;
}

export function parseAiBuildResponse(rawText: string): ParsedAiResponse {
  const filesByPath = new Map<string, ParsedFileBlock>();
  const normalized = rawText ?? '';

  FILE_BLOCK_REGEX.lastIndex = 0;
  let match: RegExpExecArray | null;
  while ((match = FILE_BLOCK_REGEX.exec(normalized)) !== null) {
    const safePath = sanitizeFilePath(match[1]);
    if (!safePath) continue;
    const content = match[2].replace(/\r\n/g, '\n').replace(/\n$/, '');
    filesByPath.set(safePath, {
      path: safePath,
      content,
      language: detectLanguage(safePath),
    });
  }

  let summary = normalized.replace(FILE_BLOCK_REGEX, '').trim();
  const incompleteMatch = OPEN_FILE_MARKER.exec(summary);
  const hasIncompleteFileBlock = Boolean(incompleteMatch);
  if (incompleteMatch) {
    summary = summary.slice(0, incompleteMatch.index).trim();
  }

  return {
    summary: summary || (filesByPath.size > 0 ? `Updated ${filesByPath.size} project file(s).` : ''),
    files: Array.from(filesByPath.values()),
    hasIncompleteFileBlock,
  };
}

export function extractClarificationQuestions(markdownText: string): string[] {
  const lines = markdownText.split(/\r?\n/);
  const questions: string[] = [];
  for (const line of lines) {
    const trimmed = line.replace(/^[-*\d.)\s]+/, '').trim();
    if (trimmed.endsWith('?') && trimmed.length >= 12 && trimmed.length <= 240) {
      questions.push(trimmed);
    }
  }
  return questions.slice(0, 5);
}

export function mergeFilesIntoProject(
  existing: ProjectFile[],
  incoming: ParsedFileBlock[],
  now = Date.now()
): ProjectFile[] {
  const byPath = new Map<string, ProjectFile>();
  for (const file of existing) {
    byPath.set(file.path, file);
  }
  for (const next of incoming) {
    const safePath = sanitizeFilePath(next.path);
    if (!safePath) continue;
    byPath.set(safePath, {
      id: encodeFileId(safePath),
      path: safePath,
      language: next.language || detectLanguage(safePath),
      content: next.content,
      updatedAt: now,
    });
  }
  return Array.from(byPath.values()).sort((a, b) => a.path.localeCompare(b.path));
}

export function analyzeProjectHealth(files: ProjectFile[]): BuildCheckIssue[] {
  const issues: BuildCheckIssue[] = [];
  if (files.length === 0) {
    issues.push({
      file: 'project',
      severity: 'warning',
      message: 'No source files yet. Switch to Build mode or pick a template.',
    });
    return issues;
  }

  const paths = new Set(files.map((f) => f.path));
  const htmlEntry = files.find((f) => f.path === 'index.html' || f.path.endsWith('.html'));
  if (!htmlEntry) {
    issues.push({
      file: 'index.html',
      severity: 'error',
      message: 'Missing index.html entry file required for live preview.',
    });
  } else {
    const hrefMatches = htmlEntry.content.matchAll(/<(?:link|script)[^>]+(?:href|src)="(\.\/[^"#?]+)"/gi);
    for (const m of hrefMatches) {
      const refPath = sanitizeFilePath(m[1]);
      if (refPath && !paths.has(refPath)) {
        issues.push({
          file: htmlEntry.path,
          severity: 'error',
          message: `Referenced file "${refPath}" does not exist in this project.`,
        });
      }
    }
  }

  for (const file of files) {
    if (file.language === 'json') {
      try {
        JSON.parse(file.content);
      } catch (err) {
        issues.push({
          file: file.path,
          severity: 'error',
          message: `Invalid JSON: ${err instanceof Error ? err.message : 'syntax error'}`,
        });
      }
    }
    if (file.language === 'javascript') {
      try {
        // Basic syntax validation without executing code
        new Function(file.content.replace(/^\s*import\s+.*?;?\s*$/gm, '').replace(/^\s*export\s+(default\s+)?/gm, ''));
      } catch (err) {
        issues.push({
          file: file.path,
          severity: 'error',
          message: `JavaScript syntax error: ${err instanceof Error ? err.message : 'invalid syntax'}`,
        });
      }
    }
  }

  return issues;
}
