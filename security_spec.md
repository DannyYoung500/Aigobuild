# AigoBuild Firestore Security Specification

## Data Invariants
1. Every document under `/users/{userId}` is strictly private to `request.auth.uid == userId`.
2. Every document under `/projects/{projectId}` has an immutable `ownerId` matching `request.auth.uid`.
3. Every subcollection document under `/projects/{projectId}/files/{fileId}` and `/projects/{projectId}/messages/{messageId}` requires the parent project to exist and belong to `request.auth.uid`.
4. All document IDs match `^[a-zA-Z0-9_-]+$` and are at most 128 characters.
5. All `createdAt` / `updatedAt` timestamps must match `request.time`.
6. No client can inject undeclared fields (`hasOnly` on create, `affectedKeys().hasOnly(...)` on update).

## Dirty Dozen Adversarial Payloads (all must return `PERMISSION_DENIED`)
1. Unauthenticated read of `/projects/abc`.
2. User A attempting to read User B's `/users/{userB}` profile.
3. User A creating `/projects/p1` with `ownerId: userB`.
4. User A listing `/projects` without `where('ownerId', '==', userA)`.
5. Shadow field injection on `/projects/p1`: adding `isAdmin: true`.
6. Mutating immutable `ownerId` or `createdAt` during update of `/projects/p1`.
7. Spoofing client timestamp `createdAt: '2020-01-01T00:00:00Z'` on create.
8. Resource poisoning: creating project with a 150-char document ID or invalid characters (`../bad`).
9. Orphan file write: creating `/projects/missing/files/f1` when parent project does not exist.
10. Cross-tenant file read/write: User A reading `/projects/{userBProject}/files/f1`.
11. Oversized content: writing a `ProjectFile` with `content` > 200,000 chars.
12. Value poisoning: updating `Project.status` to `'hacked'` or `Project.fileCount` to a string.
