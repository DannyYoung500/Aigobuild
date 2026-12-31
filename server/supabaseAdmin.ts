import { createClient, type SupabaseClient } from '@supabase/supabase-js';

let cachedClient: SupabaseClient | null = null;
let cachedConfig = '';

/**
 * Server-only Supabase client. Never import this module from browser code.
 * Prefer the current secret key name; retain the legacy service-role name only
 * for backwards-compatible deployments.
 */
export function getSupabaseAdminClient(): SupabaseClient | null {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim().replace(/\/+$/, '');
  const key = (process.env.SUPABASE_SECRET_KEY || process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();
  if (!url || !key || !/^https:\/\//i.test(url)) return null;
  const config = `${url}:${key.slice(0, 8)}`;
  if (!cachedClient || cachedConfig !== config) {
    cachedClient = createClient(url, key, {
      auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
      global: { headers: { 'X-Client-Info': 'aigobuild-server-credit-wallet' } },
    });
    cachedConfig = config;
  }
  return cachedClient;
}
