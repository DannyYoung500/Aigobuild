import { createClient } from '@supabase/supabase-js';
import { resolveSupabasePublicConfig } from './supabaseConfig';

const config = resolveSupabasePublicConfig(
  import.meta.env.VITE_SUPABASE_URL,
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY
);

export const isSupabaseConfigured = config !== null;

export const supabase = config ? createClient(config.url, config.publishableKey, { auth: { autoRefreshToken: true, persistSession: true, detectSessionInUrl: true, flowType: 'pkce' } }) : null;

export type SupabaseConnectionStatus =
  | { status: 'connected'; message: string }
  | { status: 'not_configured'; message: string }
  | { status: 'error'; message: string };

/**
 * Checks the Supabase Data API endpoint without reading or changing user data.
 * The publishable key is designed for browser use; database access must still
 * be protected by Row Level Security policies.
 */
export async function checkSupabaseConnection(): Promise<SupabaseConnectionStatus> {
  if (!config || !supabase) {
    return {
      status: 'not_configured',
      message: 'Supabase public environment variables are not configured.',
    };
  }

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(`${config.url}/rest/v1/`, {
      method: 'GET',
      headers: {
        apikey: config.publishableKey,
        Accept: 'application/openapi+json',
      },
      cache: 'no-store',
      signal: controller.signal,
    });

    if (!response.ok) {
      return {
        status: 'error',
        message: `Supabase Data API returned HTTP ${response.status}.`,
      };
    }

    return {
      status: 'connected',
      message: 'Supabase Data API is reachable.',
    };
  } catch (error) {
    return {
      status: 'error',
      message:
        error instanceof Error && error.name === 'AbortError'
          ? 'Supabase connection check timed out.'
          : 'Could not reach the Supabase Data API.',
    };
  } finally {
    window.clearTimeout(timeoutId);
  }
}
