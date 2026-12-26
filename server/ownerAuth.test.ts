import test from 'node:test';
import assert from 'node:assert/strict';
import {
  OWNER_ALLOWLIST,
  canPerformDestructiveUserAction,
  isAuthorizedOwner,
  isEmailInOwnerAllowlist,
} from './ownerAuth.ts';

test('allowlist contains both exact owner email spellings verbatim', () => {
  assert.equal(OWNER_ALLOWLIST.length, 2);
  assert.equal(OWNER_ALLOWLIST[0], 'dannyyoungofficial1@gmail.com');
  assert.equal(OWNER_ALLOWLIST[1], 'dannyyoungofficail2@gmail.com');
});

test('authorizes both exact allowlisted owner emails when emailVerified is true', () => {
  assert.equal(
    isAuthorizedOwner({ email: 'dannyyoungofficial1@gmail.com', emailVerified: true }),
    true
  );
  assert.equal(
    isAuthorizedOwner({ email: 'DANNYOUNGOFFICIAL1@gmail.com', emailVerified: true }),
    false
  );
  assert.equal(
    isAuthorizedOwner({ email: 'DannyYoungOfficial1@gmail.com', emailVerified: true }),
    true
  );
  assert.equal(
    isAuthorizedOwner({ email: 'dannyyoungofficail2@gmail.com', emailVerified: true }),
    true
  );
  assert.equal(
    isAuthorizedOwner({ email: '  DANNYOUNGOFFICAIL2@GMAIL.COM ', emailVerified: true }),
    false
  );
  assert.equal(
    isAuthorizedOwner({ email: '  DANNYYOUNGOFFICAIL2@GMAIL.COM ', emailVerified: true }),
    true
  );
});

test('rejects corrected spelling of second owner email and ordinary users', () => {
  assert.equal(isEmailInOwnerAllowlist('dannyyoungofficial2@gmail.com'), false);
  assert.equal(isEmailInOwnerAllowlist('user@example.com'), false);
  assert.equal(isEmailInOwnerAllowlist(''), false);
  assert.equal(isEmailInOwnerAllowlist(null), false);
});

test('rejects unverified email claims even for allowlisted owner addresses', () => {
  assert.equal(
    isAuthorizedOwner({ email: 'dannyyoungofficial1@gmail.com', emailVerified: false }),
    false
  );
  assert.equal(
    isAuthorizedOwner({ email: 'dannyyoungofficail2@gmail.com', emailVerified: false }),
    false
  );
});

test('blocks destructive actions against immutable owners and self', () => {
  const ownerTarget = canPerformDestructiveUserAction({
    actorUid: 'u1',
    actorEmail: 'dannyyoungofficial1@gmail.com',
    targetUid: 'u2',
    targetEmail: 'dannyyoungofficail2@gmail.com',
  });
  assert.equal(ownerTarget.allowed, false);

  const selfTarget = canPerformDestructiveUserAction({
    actorUid: 'u1',
    actorEmail: 'dannyyoungofficial1@gmail.com',
    targetUid: 'u1',
    targetEmail: 'ordinary@example.com',
  });
  assert.equal(selfTarget.allowed, false);

  const normalUser = canPerformDestructiveUserAction({
    actorUid: 'u1',
    actorEmail: 'dannyyoungofficial1@gmail.com',
    targetUid: 'u3',
    targetEmail: 'customer@example.com',
  });
  assert.equal(normalUser.allowed, true);
});
