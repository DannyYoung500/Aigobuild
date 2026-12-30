import test from 'node:test';
import assert from 'node:assert/strict';
import { getSupabaseAdminConfig } from './supabaseAdminConfig.ts';

test('uses the server-only Supabase secret key', () => {
  const config = getSupabaseAdminConfig({
    SUPABASE_URL: 'https://example.supabase.co/',
    SUPABASE_SECRET_KEY: 'sb_secret_test',
  } as NodeJS.ProcessEnv);
  assert.deepEqual(config, {
    url: 'https://example.supabase.co',
    serviceRoleKey: 'sb_secret_test',
  });
});

test('prefers the current secret key over the legacy service-role key', () => {
  const config = getSupabaseAdminConfig({
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SECRET_KEY: 'sb_secret_current',
    SUPABASE_SERVICE_ROLE_KEY: 'legacy_key',
  } as NodeJS.ProcessEnv);
  assert.equal(config?.serviceRoleKey, 'sb_secret_current');
});

test('supports the legacy key during migration', () => {
  const config = getSupabaseAdminConfig({
    SUPABASE_URL: 'https://example.supabase.co',
    SUPABASE_SERVICE_ROLE_KEY: 'legacy_key',
  } as NodeJS.ProcessEnv);
  assert.equal(config?.serviceRoleKey, 'legacy_key');
});

test('rejects missing keys and non-HTTPS project URLs', () => {
  assert.equal(getSupabaseAdminConfig({ SUPABASE_URL: 'https://example.supabase.co' } as NodeJS.ProcessEnv), null);
  assert.equal(getSupabaseAdminConfig({ SUPABASE_URL: 'http://example.supabase.co', SUPABASE_SECRET_KEY: 'secret' } as NodeJS.ProcessEnv), null);
});
