# AigoBuild Platform Foundation

Status: architecture plan and migration audit. This document does not change production data or deploy infrastructure.

## Decision

Keep the existing React + TypeScript + Vite frontend and Vercel project. Use Supabase as the durable system of record:

- Supabase Auth for identity and sessions.
- Supabase Postgres for users, projects, files, messages, workspaces, integrations, billing, credit ledger, owner settings, audit events and usage.
- Supabase Storage for user uploads, screenshots and generated assets.
- RLS for user/workspace data isolation.
- Server-only API handlers for AI provider keys, billing mutations, owner operations and external integrations.
- Vercel for the frontend and stateless API endpoints. Do not rely on serverless local files or process memory for durable state.

Keep the current Express route behavior during migration. Extract route handlers into request-scoped API modules and convert the current synchronous JSON-file store to asynchronous Postgres repositories. Use transactions/RPCs for credit reservation, settlement, refunds, idempotency and other multi-row financial operations.

## Audit findings (2026-12-30)

- The current server starts Express with `app.listen` from `server.ts`; the Vercel preview is a Vite static deployment and `/api/health` returns 404.
- `server/store.ts` persists the server's broad application state to `data/aigobuild-store.json`. That is not durable or shared in a serverless runtime.
- The browser already uses Supabase Auth with PKCE and the publishable key.
- The API verifies Supabase access tokens by calling the Auth user endpoint.
- The connected Supabase project already contains RLS-protected tables for profiles, workspaces, memberships, invitations, projects, project files/messages, project access, activity, connected services, custom connectors, usage events, deployments and workspace credit accounts/ledger.
- The database contains existing profile, project and message records. Preserve them; do not reset, truncate or replace the database.
- The live database migration history does not match all migration files currently in the repository. Billing/owner schema parity must be reconciled before applying any missing migrations. Do not blindly replay the whole migration folder.
- The Vercel project currently has the Supabase URL and publishable key in its environments. No service-role secret was exposed or available during this audit. Never place a service-role/secret key in a `VITE_` variable or browser bundle.

## Required implementation phases

### Phase 1 — deployment and auth boundary
1. Extract an Express app factory that can run locally and behind Vercel API handlers.
2. Add API function entry points and route smoke tests; retain the SPA rewrite only for non-API paths.
3. Verify Supabase Auth sign-up, email confirmation, sign-in, sign-out, refresh and protected API calls on Preview.
4. Configure the Supabase Auth Site URL and redirect allowlist for local, Preview and Production origins.

### Phase 2 — durable application data
1. Map every `ServerStoreData` collection to a normalized Postgres table/repository.
2. Reuse existing tables where their columns and RLS semantics match; create migrations only for missing tables/columns.
3. Implement request-scoped Supabase clients using the caller's verified JWT for normal user/workspace operations.
4. Use a narrowly scoped server-only secret only for operations that genuinely require privileged access; never expose it to the browser.
5. Move connector secrets to encrypted server-side storage and keep secret-bearing columns unavailable to client roles.
6. Add integration tests for ownership, workspace roles, isolation and persistence across independent function invocations.

### Phase 3 — billing and owner controls
1. Reconcile existing workspace credit tables with the billing engine before enabling billing writes.
2. Move plan entitlements, subscriptions, payment events, reservations, credit buckets and ledger records into normalized tables.
3. Implement atomic database transactions for reserve/settle/release and idempotent webhook handling.
4. Move owner controls, staff roles, feature flags, audit logs and security events into protected tables.
5. Ensure owner authorization is derived from trusted server/database records, never editable user metadata.

### Phase 4 — AI and integrations
1. Keep provider credentials server-only.
2. Auto selects only approved free models; no paid fallback for Free or Auto.
3. Enforce model entitlements, request limits and credit reservations server-side.
4. Add provider timeouts, fallback only to another approved free model, usage accounting and circuit breakers.
5. Verify streamed responses, attachments, error handling and credit settlement.

### Phase 5 — release
1. Run unit, integration, security and Preview browser tests.
2. Confirm database migration parity and Supabase security/performance issues.
3. Test a real new account and a returning account.
4. Test project create/edit/reload, workspace membership, AI request, credit reservation and release.
5. Merge only after all required checks pass; deploy Production only after Preview acceptance.

## Non-negotiable safeguards

- No destructive schema or data operations without a reviewed migration and backup.
- No production release while API routes return 404.
- No local JSON file or process memory as the source of truth.
- No service-role key in client-side environment variables.
- No billing logic trusted to the browser.
- No paid model fallback for Auto/free entitlement.
- Preserve existing user accounts, project records, messages and agreed product entitlements.
