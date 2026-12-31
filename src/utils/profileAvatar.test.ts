import assert from 'node:assert/strict';
import test from 'node:test';
import { getProfileAvatarUrl } from './profileAvatar.ts';

test('prefers the saved AigoBuild profile photo over provider metadata', () => {
  assert.equal(
    getProfileAvatarUrl(
      'https://cdn.example.com/custom-avatar.webp',
      { avatar_url: 'https://google.example.com/provider-avatar.png' }
    ),
    'https://cdn.example.com/custom-avatar.webp'
  );
});

test('supports common OAuth avatar metadata fields', () => {
  assert.equal(
    getProfileAvatarUrl(null, { picture: 'https://images.example.com/google-user.png' }),
    'https://images.example.com/google-user.png'
  );
  assert.equal(
    getProfileAvatarUrl(null, {}, [
      { identity_data: { avatar_url: 'https://images.example.com/identity-user.png' } },
    ]),
    'https://images.example.com/identity-user.png'
  );
});

test('rejects insecure, malformed and non-web avatar URLs', () => {
  assert.equal(getProfileAvatarUrl('http://example.com/avatar.png'), null);
  assert.equal(getProfileAvatarUrl('javascript:alert(1)'), null);
  assert.equal(getProfileAvatarUrl('data:image/png;base64,abc'), null);
  assert.equal(getProfileAvatarUrl('/avatar.png'), null);
});

test('falls through invalid saved URLs to a valid provider photo', () => {
  assert.equal(
    getProfileAvatarUrl('http://invalid.example/avatar.png', {
      avatar_url: 'https://provider.example/avatar.png',
    }),
    'https://provider.example/avatar.png'
  );
});
