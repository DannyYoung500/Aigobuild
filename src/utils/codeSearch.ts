export interface SearchMatch {
  line: number;
  column: number;
  preview: string;
}

export interface FileSearchResult {
  fileId: string;
  path: string;
  matches: SearchMatch[];
}

export function searchAcrossFiles(
  files: Array<{ id: string; path: string; content: string }>,
  rawQuery: string,
  options?: { caseSensitive?: boolean; maxMatchesPerFile?: number; maxTotalMatches?: number }
): { results: FileSearchResult[]; totalMatches: number } {
  const query = rawQuery.trim();
  if (!query) return { results: [], totalMatches: 0 };

  const caseSensitive = Boolean(options?.caseSensitive);
  const maxPerFile = options?.maxMatchesPerFile ?? 12;
  const maxTotal = options?.maxTotalMatches ?? 120;
  const needle = caseSensitive ? query : query.toLowerCase();

  const results: FileSearchResult[] = [];
  let totalMatches = 0;

  for (const file of files) {
    if (totalMatches >= maxTotal) break;
    const lines = file.content.replace(/\r\n/g, '\n').split('\n');
    const matches: SearchMatch[] = [];

    for (let i = 0; i < lines.length; i++) {
      if (matches.length >= maxPerFile || totalMatches >= maxTotal) break;
      const rawLine = lines[i];
      const hay = caseSensitive ? rawLine : rawLine.toLowerCase();
      const idx = hay.indexOf(needle);
      if (idx !== -1) {
        matches.push({
          line: i + 1,
          column: idx + 1,
          preview: rawLine.trim().slice(0, 140),
        });
        totalMatches++;
      }
    }

    if (matches.length > 0) {
      results.push({
        fileId: file.id,
        path: file.path,
        matches,
      });
    }
  }

  return { results, totalMatches };
}
