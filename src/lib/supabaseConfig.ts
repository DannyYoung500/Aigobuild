export interface SupabasePublicConfig {
  url: string;
  publishableKey: string;
}

export function resolveSupabasePublicConfig(
  url?: string | null,
  publishableKey?: string | null
): SupabasePublicConfig | null {
  const cleanUrl = url?.trim().replace(/\/+$/, '');
  const cleanKey = publishableKey?.trim();

  if (!cleanUrl || !cleanKey) return null;

  try {
    const parsed = new URL(cleanUrl);
    const isLocalDevelopment =
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1');

    if (parsed.protocol !== 'https:' && !isLocalDevelopment) return null;
    return { url: cleanUrl, publishableKey: cleanKey };
  } catch {
    return null;
  }
}
