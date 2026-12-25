import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildSafeCreateTableSql,
  isPrivateOrLocalHostname,
  sanitizePostHogHost,
  validateDomainName,
  validateEnvVarKey,
  validateGitHubRepo,
  validatePublicHttpsUrl,
  validateSqlIdentifier,
  validateSupabaseProjectUrl,
} from './validators.ts';
import { encryptJsonObject, decryptJsonObject, encryptSecret, decryptSecret } from './crypto.ts';
import { hasMinRole } from './store.ts';

test('validateSupabaseProjectUrl accepts official Supabase HTTPS hosts only', () => {
  const ok = validateSupabaseProjectUrl('https://abcdefghijkl.supabase.co/some/path');
  assert.deepEqual(ok, { url: 'https://abcdefghijkl.supabase.co', projectRef: 'abcdefghijkl' });
  assert.equal(validateSupabaseProjectUrl('http://abcdefghijkl.supabase.co'), null);
  assert.equal(validateSupabaseProjectUrl('https://169.254.169.254/latest/meta-data'), null);
  assert.equal(validateSupabaseProjectUrl('https://localhost:54321'), null);
  assert.equal(validateSupabaseProjectUrl('https://evil.example.com'), null);
});

test('validatePublicHttpsUrl and isPrivateOrLocalHostname block SSRF targets', () => {
  assert.equal(isPrivateOrLocalHostname('127.0.0.1'), true);
  assert.equal(isPrivateOrLocalHostname('10.0.0.5'), true);
  assert.equal(isPrivateOrLocalHostname('192.168.1.10'), true);
  assert.equal(isPrivateOrLocalHostname('169.254.169.254'), true);
  assert.equal(isPrivateOrLocalHostname('metadata.google.internal'), true);
  assert.equal(validatePublicHttpsUrl('http://example.com/hook'), null);
  assert.equal(validatePublicHttpsUrl('https://127.0.0.1/hook'), null);
  assert.equal(validatePublicHttpsUrl('https://hooks.example.com/webhook'), 'https://hooks.example.com/webhook');
});

test('validateSqlIdentifier and buildSafeCreateTableSql reject unsafe input', () => {
  assert.equal(validateSqlIdentifier('valid_table_1'), 'valid_table_1');
  assert.equal(validateSqlIdentifier('users; DROP TABLE users;--'), null);
  assert.equal(validateSqlIdentifier('123bad'), null);

  const sql = buildSafeCreateTableSql('invoices', [
    { name: 'id', type: 'uuid', primaryKey: true, defaultUuid: true },
    { name: 'total', type: 'numeric', nullable: false },
  ]);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS "public"\."invoices"/);
  assert.match(sql, /ENABLE ROW LEVEL SECURITY/);

  assert.throws(() =>
    buildSafeCreateTableSql('invoices', [
      { name: 'id', type: 'uuid' },
      { name: 'id', type: 'text' },
    ])
  );
  assert.throws(() =>
    buildSafeCreateTableSql('bad;table', [{ name: 'id', type: 'uuid' }])
  );
});

test('validateEnvVarKey, validateDomainName, validateGitHubRepo, sanitizePostHogHost', () => {
  assert.equal(validateEnvVarKey('API_SECRET_KEY'), 'API_SECRET_KEY');
  assert.equal(validateEnvVarKey('lower_key'), null);
  assert.equal(validateDomainName('app.example.com'), 'app.example.com');
  assert.equal(validateDomainName('http://app.example.com'), null);
  assert.equal(validateGitHubRepo('acme/aigobuild'), 'acme/aigobuild');
  assert.equal(validateGitHubRepo('../etc/passwd'), null);
  assert.equal(sanitizePostHogHost('https://eu.posthog.com'), 'https://eu.posthog.com');
  assert.equal(sanitizePostHogHost('https://evil.example.com'), null);
});

test('RBAC hasMinRole enforces strict hierarchy', () => {
  assert.equal(hasMinRole('owner', 'admin'), true);
  assert.equal(hasMinRole('admin', 'editor'), true);
  assert.equal(hasMinRole('editor', 'viewer'), true);
  assert.equal(hasMinRole('viewer', 'editor'), false);
  assert.equal(hasMinRole('editor', 'admin'), false);
  assert.equal(hasMinRole('admin', 'owner'), false);
});

test('AES-256-GCM credential encryption round-trips cleanly', () => {
  const secret = 'tok_live_example_12345';
  const encrypted = encryptSecret(secret);
  assert.notEqual(encrypted, secret);
  assert.equal(decryptSecret(encrypted), secret);

  const obj = { apiKey: 'sb_secret_abc', projectUrl: 'https://demo1234.supabase.co' };
  const encObj = encryptJsonObject(obj);
  assert.deepEqual(decryptJsonObject(encObj), obj);
});
