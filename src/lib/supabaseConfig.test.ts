import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveSupabasePublicConfig } from './supabaseConfig';

test('accepts a valid HTTPS Supabase project URL and publishable key', () => {
  assert.deepEqual(
    resolveSupabasePublicConfig('https://example.supabase.co/', 'sb_publishable_test'),
    {
      url: 'https://example.supabase.co',
      publishableKey: 'sb_publishable_test',
    }
  );
});

test('trims the URL and publishable key before creating the client config', () => {
  assert.deepEqual(
    resolveSupabasePublicConfig(' https://example.supabase.co/// ', ' sb_publishable_test '),
    { url: 'https://example.supabase.co', publishableKey: 'sb_publishable_test' }
  );
});

test('does not configure Supabase when either public setting is missing', () => {
  assert.equal(resolveSupabasePublicConfig('', 'sb_publishable_test'), null);
  assert.equal(resolveSupabasePublicConfig('https://example.supabase.co', ''), null);
});

test('rejects insecure non-local Supabase URLs', () => {
  assert.equal(
    resolveSupabasePublicConfig('http://example.supabase.co', 'sb_publishable_test'),
    null
  );
});

test('allows HTTP for local Supabase development', () => {
  assert.deepEqual(
    resolveSupabasePublicConfig('http://127.0.0.1:54321', 'local-key'),
    { url: 'http://127.0.0.1:54321', publishableKey: 'local-key' }
  );
});
