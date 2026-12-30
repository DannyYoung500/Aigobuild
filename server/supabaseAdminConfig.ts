/**
 * Server-only Supabase privileged key configuration.
 *
 * Prefer the current sb_secret_ key. The legacy service-role variable remains
 * a compatibility fallback during migration; neither value may be exposed to
 * browser bundles or returned by API responses.
 */
export interface SupabaseAdminConfig {
  url: string;
  serviceRoleKey: string;
}

export function getSupabaseAdminConfig(
  env: NodeJS.ProcessEnv = process.env
): SupabaseAdminConfig | null {
  const url = (env.SUPABASE_URL || env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const serviceRoleKey = (env.SUPABASE_SECRET_KEY || env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !serviceRoleKey || !/^https:\/\//i.test(url)) return null;
  return { url, serviceRoleKey };
}
