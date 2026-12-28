import test from 'node:test';
import assert from 'node:assert/strict';
import { requireUserId } from './storageAuth';

test('requires a Supabase-authenticated user for private project persistence', () => {
  assert.throws(() => requireUserId(null), /Sign in to AigoBuild/);
});

test('returns the authenticated Supabase user id unchanged', () => {
  assert.equal(requireUserId('user-123'), 'user-123');
});
