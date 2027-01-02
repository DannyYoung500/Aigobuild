export interface WebSearchSource {
  title: string;
  url: string;
  snippet: string;
  domain: string;
}

function asRecord(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function cleanText(value: unknown, maxLength: number): string {
  return typeof value === 'string'
    ? value.replace(/\s+/g, ' ').trim().slice(0, maxLength)
    : '';
}

/** Extract only provider-returned search results; never infer sources from model prose. */
export function extractGroqSearchSources(executedTools: unknown, limit = 12): WebSearchSource[] {
  if (!Array.isArray(executedTools)) return [];
  const sources: WebSearchSource[] = [];
  const seen = new Set<string>();

  for (const rawTool of executedTools) {
    const tool = asRecord(rawTool);
    const searchResults = asRecord(tool?.search_results);
    const rawResults = Array.isArray(searchResults?.results) ? searchResults.results : [];
    const browserResults = Array.isArray(tool?.browser_results) ? tool.browser_results : [];
    const candidates = [...rawResults, ...browserResults];

    for (const rawResult of candidates) {
      const result = asRecord(rawResult);
      if (!result) continue;
      const rawUrl = cleanText(result.url, 2048);
      if (!rawUrl) continue;

      let parsed: URL;
      try {
        parsed = new URL(rawUrl);
      } catch {
        continue;
      }
      if (!['https:', 'http:'].includes(parsed.protocol) || parsed.username || parsed.password) continue;
      parsed.hash = '';
      const url = parsed.toString();
      if (seen.has(url)) continue;
      seen.add(url);

      const domain = parsed.hostname.toLowerCase().replace(/^www\./, '');
      const title = cleanText(result.title, 180) || domain;
      const snippet = cleanText(result.content ?? result.snippet, 320);
      sources.push({ title, url, snippet, domain });
      if (sources.length >= Math.max(1, Math.min(12, limit))) return sources;
    }
  }

  return sources;
}
