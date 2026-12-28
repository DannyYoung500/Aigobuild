# AigoBuild — Master Platform & Owner Dashboard Build Brief

**Purpose:** A complete product and implementation brief for evolving AigoBuild into a polished AI website/application builder with a secure Owner Control Center, a capable user workspace, real integrations, transparent credits, and production-grade operations.

**Project context**
- Product: **AigoBuild**
- Repository: `DannyYoung500/Aigobuild`
- Supabase project: `yxsqkngzsuoqxirhgnqg`
- Production URL currently known: `https://aigobuild-app.vercel.app`
- Stack direction: existing application + GitHub + Supabase + Vercel.
- Product positioning: a general AI website and web-application builder. **Do not position it as a Telegram Mini App builder.**
- Visual direction: premium, restrained, dark graphite/black with white and subtle silver accents. Avoid loud blue, purple, cyan, and generic neon gradients.
- Preserve the existing brand logo unless the owner explicitly approves a change.
- Keep the existing landing-page navigation/menu and AI prompt composer unchanged when working on other areas. Do not introduce a language selector or an unrequested mobile drawer.
- The owner wants to discuss and approve product decisions before implementation. This document is a specification and prompt pack, not permission to merge or deploy.

---

## 1. Product vision

Build AigoBuild as a reliable AI creation platform where users can:
1. Describe a website or web application in natural language.
2. Generate and iterate on a real project.
3. Preview and manage project files.
4. Connect external services and development tools.
5. Manage projects, usage, credits, and billing.
6. Publish and maintain their work.

The platform owner must be able to operate the business through a separate, secure Owner Control Center without editing production database records manually.

The product must feel like a cohesive, premium software platform—not a collection of disconnected dashboard pages. All visible controls must work. Never show a fake “Connected”, “Paid”, “Published”, “Saved”, or “Completed” state.

## 2. Product roles and access boundaries

### Platform roles
- **Owner / Super Admin:** full platform configuration, subject to strong authentication and audit logging.
- **Admin:** explicitly delegated administrative permissions.
- **Support:** limited account lookup and support actions; no unrestricted billing or secret access.
- **Finance:** billing, invoices, refunds and financial reporting; no access to customer project contents unless separately authorized.
- **Read-only / Analyst:** dashboards and reports without mutation permissions.
- **User:** normal AigoBuild customer.
- **Workspace Owner / Member:** optional customer-side team roles, separate from platform staff roles.

### Security requirements
- Enforce roles and permissions on the server/API, not only by hiding frontend routes or buttons.
- Never trust a role, owner email, subscription, balance, or entitlement supplied by the browser.
- Use Supabase Auth for identity and server-verified authorization for privileged actions.
- Keep platform provider secrets and payment secrets server-side. Never return secret values to browser code.
- Use Row Level Security (RLS) on every customer-data table. Deny by default and test both allowed and denied access.
- Separate platform credentials from users’ own OAuth connections and API credentials.
- Record sensitive administrative actions in an append-only audit trail.
- Require confirmation and a reason for high-impact actions. Consider re-authentication or a second approver for especially risky operations.
- Support access revocation, session revocation, key rotation, and emergency disablement.
- Do not log passwords, access tokens, API secrets, payment card data, or full sensitive payloads.

---

## 3. Owner Control Center — complete navigation and features

Create a separate owner-only route and layout, visually consistent with AigoBuild but clearly distinct from the customer workspace. Use a professional sidebar grouped by operational purpose, global search, clear page titles, breadcrumbs, filters, pagination, and responsive tables.

### A. Owner Overview
Show real, time-bounded operational metrics:
- Total registered users, new signups, daily/weekly/monthly active users.
- Active workspaces and projects.
- Active subscriptions and plan distribution.
- Gross revenue, net revenue where available, refunds, failed payments, and recurring revenue metrics when data supports them.
- Credits issued, consumed, refunded, expired, and outstanding.
- AI requests, model/provider usage, token consumption where available, estimated provider cost, and cost per successful build.
- Build success/failure rates, queue depth, latency, and recent errors.
- Integration connection health and webhook delivery health.
- Recent security events and owner actions.
- Date range, comparison period, and export controls.

Every metric must come from real data. Clearly label unavailable metrics; do not invent sample production figures.

### B. User & Account Management
- Search by email, user ID, workspace, plan, account status, and provider customer ID.
- Filter, sort, paginate, and export appropriately permissioned data.
- User profile overview: signup date, verification status, last activity, authentication method, workspace membership, projects, plan, entitlements, credit balance, usage, billing state, integrations, and support history.
- Suspend, reactivate, or restrict accounts with a reason and audit record.
- Revoke sessions and initiate supported account-recovery workflows.
- Manage invitations and workspace membership.
- View account lifecycle events and relevant security events.
- Offer a **read-only “view as customer”** support mode first. If write-capable impersonation is ever added, make it time-limited, reason-required, visibly bannered, narrowly permissioned, and fully audited. Never make it invisible.
- Do not expose customer passwords, OAuth tokens, API secrets, or private project content to staff by default.

### C. Plans, Pricing & Entitlements
The owner controls plans and pricing. Build configurable plan management without hardcoding commercial values:
- Create, edit, archive, publish, and reorder plans.
- Configure plan name, description, billing interval, currency, displayed price, trial policy if enabled, and availability.
- Configure feature entitlements and usage limits per plan.
- Configure model availability, project limits, collaboration limits, deployment capabilities, storage, connector access, and support level.
- Support monthly and annual billing structures if enabled.
- Support plan upgrades, downgrades, cancellation, grace periods, and plan changes.
- Preview how a plan appears to users before publishing.
- Maintain version/history of plan changes.
- Distinguish displayed pricing from authoritative payment-provider price IDs.
- Do not choose or invent final prices, allowances, currencies, or trial rules. Keep these owner-configurable and **undecided until explicitly approved**.

### D. Credits & Usage Economy
Use a **hybrid credit model**: subscription-included credits plus optional one-time credit purchases. The owner will decide all amounts, costs, prices, expiry rules, and billing details later. Do not hardcode example values as policy.

Owner controls:
- Define credit packages and subscription allowances.
- Define cost rules for builds, edits, AI messages, model/provider usage, image generation, and other billable operations.
- Set per-plan limits, optional spending caps, and low-credit warning thresholds.
- Grant, deduct, refund, or adjust credits with mandatory reason and audit record.
- Configure expiry and rollover policies independently for each credit source.
- View the complete immutable transaction ledger and reconcile balances.
- View usage by user, workspace, project, model, provider, feature, and date.
- Detect unusual usage, repeated failures, duplicate charges, and potential abuse.
- Configure promotional grants and referral credits if introduced.
- Provide a dry-run/preview before bulk credit changes.

**Recommended credit-consumption policy to discuss:** consume the earliest-expiring promotional credits first, then subscription credits, then purchased credits—subject to clearly disclosed rules. This is a recommendation, not a finalized rule.

**User-facing credit experience**
- Always show the current balance in the AI chat header.
- Show a clear cost estimate before a chargeable operation starts.
- Show actual credits consumed after a successful operation.
- Provide a detailed credit history with date, action, project, amount, status, and explanation.
- Warn users when they approach a configurable low-balance threshold.
- Prevent chargeable work from starting when the balance is insufficient.
- Provide an upgrade/top-up route where enabled.
- Handle failed, cancelled, retried, and partially completed operations fairly and idempotently.
- Users must never be charged twice for the same operation because of retries or duplicate requests.
- Display the credit balance on the billing page and relevant dashboard areas too.

**Technical rule:** balances must be calculated/enforced server-side using atomic ledger transactions. Browser state, local storage, session storage, and editable profile preferences must never be the authoritative balance.

### E. Payments, Billing & Finance
- Payment provider configuration (initially consider Stripe and Paystack based on supported markets and business requirements).
- Hosted checkout where possible; never store raw card data.
- Subscription lifecycle, invoices, receipts, payment attempts, failed payments, refunds, disputes, and cancellations.
- Verified, idempotent webhook processing with event history and retry handling.
- Reconciliation between payment provider records and AigoBuild entitlements.
- Manual financial adjustments only for authorized finance/owner roles and always audited.
- Show payment-provider configuration status without revealing secrets.
- Support currency and tax presentation only where the business is prepared to handle it correctly.
- Do not claim a payment method is live until credentials, webhooks, and end-to-end tests are complete.

### F. Integrations & Connector Administration
Owner-managed integrations are the initial approach. External developer/company submissions can be a future, separately approved marketplace phase.

Owner can:
- Add, edit, test, enable, disable, and retire providers.
- Configure provider display name, category, description, official logo/brand asset, documentation link, supported connection method, OAuth endpoints, scopes, redirect/callback configuration, API base URL, required fields, and supported capabilities.
- Configure platform-owned API credentials securely on the server.
- Define whether a provider uses platform credentials, user-owned OAuth, user-supplied API keys, or a combination.
- Set plan eligibility, regional availability where relevant, feature flags, usage/rate limits, and maintenance state.
- Set provider health checks, connection tests, error messages, and retry behavior.
- View connection counts, failures, usage, and provider costs.
- Rotate and revoke credentials without exposing old secret values.
- Maintain integration version and change history.

User connector experience:
- Search and browse integrations by category.
- View official provider identity, purpose, supported capabilities, required permissions/scopes, and setup instructions.
- Connect using a real OAuth flow or securely submit their own API key when appropriate.
- Support multiple accounts where the provider allows it.
- Show accurate states: Not connected, Connecting, Connected, Expired, Error, Reconnect required, Disabled.
- Test, reconnect, disconnect, and revoke access.
- Explain exactly which permissions are requested.
- Never display a connected state until the backend confirms a valid connection.
- Never expose platform-level secrets to users.
- Provide clear empty, loading, error, and success states.

Potential integration categories:
1. AI models and providers.
2. Source control and development: GitHub, GitLab, Bitbucket.
3. Hosting and deployment: Vercel, Netlify, Cloudflare.
4. Databases and backend: Supabase, Firebase, other supported databases.
5. Design and assets: Figma and supported asset libraries.
6. Productivity: Google Drive, Docs, Sheets, Calendar, Notion, Linear, Trello.
7. Communication: Slack, Discord, email providers.
8. Payments and commerce: Stripe, Paystack and supported commerce providers.
9. Automation: approved webhook and workflow platforms.
10. Storage and file services.

Use genuine provider logos and follow provider brand guidelines. Prefer official SVG/logo assets or a maintained icon source with proper licensing. Do not invent provider marks. Provide a neutral fallback icon when a genuine asset is unavailable.

### G. AI Providers, Models & Agents
- Configure supported model providers and server-side credentials.
- Enable/disable models and define default/fallback models.
- Define model capabilities, context limits, supported modalities, and availability.
- Configure per-plan model access and request limits.
- Define model-specific credit rates and cost accounting.
- Monitor latency, errors, token use, estimated cost, and success rates.
- Configure safe fallback behavior when a provider is unavailable.
- Manage system prompts, reusable prompt templates, and version history.
- Manage AI agents and tools with explicit permissions and scope.
- Add moderation, abuse prevention, rate limits, and safety policies.
- Test configuration in a staging/test mode before publishing.
- Keep secrets server-side and redact them in all views and logs.

### H. API Management & Webhooks
- Platform API keys with creation, scoped permissions, expiry, rotation, revocation, and last-used timestamps.
- Never show a secret again after creation; show only a masked identifier.
- Per-key rate limits, quotas, and usage analytics.
- API versioning, request validation, and documented error responses.
- Webhook endpoint registration, signing secrets, delivery attempts, retries, replay controls, and failure history.
- Correlation/request IDs for tracing.
- Provide OpenAPI documentation where a public API is intentionally supported.
- Separate internal service credentials from customer-facing API keys.

### I. Analytics, Usage & Cost Intelligence
- Active users, retention, activation, conversion, churn, and cohort reporting when data supports it.
- Build funnel: prompt submitted → build started → build completed → preview opened → deployed.
- AI provider and model costs, token/request usage, cost per project, and gross margin estimates.
- Credit usage by operation and user segment.
- Subscription conversion and payment failure trends.
- Connector adoption, OAuth failures, and provider health.
- Export permissioned reports.
- Clearly distinguish actual provider charges from estimates.
- Avoid collecting unnecessary personal data.

### J. Projects, Workspaces & Deployments
- Search and inspect project/workspace metadata and ownership.
- View build/deployment status, timestamps, and error summaries.
- Safe retry for failed jobs where idempotent.
- Project transfer and ownership recovery workflows with safeguards.
- Deployment provider status, custom domain status, and deployment history.
- GitHub connection/sync status.
- Storage and resource usage.
- Never expose private source code or user content in broad analytics views.

### K. Feature Flags & Release Management
- Global and per-plan feature flags.
- User/workspace-specific controlled rollouts.
- Beta access and allowlists.
- Kill switches for broken or costly features.
- Staging preview and publish workflow.
- Change history and rollback.
- Never use feature flags as a substitute for server-side authorization.

### L. Notifications & Communications
- In-app announcements and notification centre.
- Transactional email templates and delivery status.
- System maintenance notices and incident updates.
- User segments and announcement scheduling.
- Opt-out and preference controls where applicable.
- Template preview and test send.
- Delivery, bounce, and failure monitoring.
- Avoid sending marketing communications without appropriate consent.

### M. Support & Operations
- Support inbox or ticket integration if selected.
- User/account lookup and support history.
- Internal notes separated from customer-visible replies.
- Escalation, priority, status, and assignment.
- Read-only customer view for troubleshooting.
- Retry failed background jobs and notification deliveries where safe.
- Incident dashboard and status page integration.
- Data export/deletion request workflow.
- Support actions must be scoped and audited.

### N. Security, Privacy & Compliance
- Admin role and permission management.
- Strong owner authentication and optional MFA enforcement.
- Session inventory and revocation.
- API key and OAuth credential inventory.
- Security event monitoring and alerting.
- Append-only audit logs with filters and controlled export.
- Data retention and deletion policies.
- User data export and account deletion workflows.
- Backup status, restore procedures, and disaster-recovery documentation.
- Rate limiting, abuse prevention, bot protection, and suspicious activity alerts.
- Secret redaction and least-privilege access.
- Privacy policy, terms, and consent configuration.
- Do not claim legal or regulatory compliance without a real assessment.

### O. Platform Settings & Branding
- Platform name, logo, favicon, brand assets, support contact, legal links, SEO metadata.
- Default workspace and project settings.
- Maintenance mode and user-facing maintenance message.
- Allowed signup methods and domain restrictions if needed.
- Default AI model and safe fallback.
- Default notification settings.
- Regional and language settings only when intentionally supported.
- Environment/status indicators for production, preview, and development.
- Sensitive changes require confirmation and audit logging.

### P. Marketplace & Future Ecosystem
Future phase, not required for the first release:
- Third-party developers submit integrations for review.
- Approval/rejection workflow and security review.
- Developer profiles, documentation, versioning, permissions, and usage limits.
- Template/component marketplace.
- Revenue share and payout management only after legal, tax, and payment operations are designed.
- Public API and developer portal.

---

## 4. User workspace and AI chat requirements

The customer workspace should include:
- Dashboard/home with recent projects and clear “create project” action.
- AI chat/workspace with persistent conversation history.
- Credit balance, cost preview, actual operation cost, and usage history.
- Project list, search, filters, status, and ownership.
- Preview and editing workspace.
- File and asset management.
- Integrations/connectors.
- Billing, plan, invoices, and top-ups where enabled.
- Account/security settings.
- Notifications and help/support.
- GitHub and deployment connections.
- Clear empty/loading/error/success states throughout.

AI chat:
- Maintain the existing composer and landing-page prompt experience unless a separately approved task explicitly changes it.
- Support natural-language website and web-app creation prompts.
- Make the selected model and mode understandable.
- Display build progress and actionable errors.
- Show what changed after edits.
- Provide preview, retry, rollback/checkpoint, and project navigation where supported.
- Show credit estimates before billable actions and actual charges after completion.
- Do not charge for a failed operation unless a documented, owner-approved policy explicitly defines a billable partial result.
- Use server-side operation IDs and idempotency keys to prevent duplicate charges.

---

## 5. Data architecture — proposed domains

Design normalized tables and server functions around these domains. Inspect the existing schema first and reuse or safely migrate existing structures; do not create duplicate competing sources of truth.

### Identity and authorization
- `profiles` (existing if present)
- `platform_roles`
- `platform_role_permissions`
- `user_role_assignments`
- `workspaces`
- `workspace_members`
- `workspace_invitations`

### Plans and entitlements
- `plans`
- `plan_versions`
- `plan_entitlements`
- `user_entitlement_overrides`
- `subscriptions`
- `subscription_events`

### Credits and usage
- `credit_accounts`
- `credit_ledger`
- `credit_packages`
- `credit_rules`
- `credit_reservations` (if pre-authorizing estimated costs)
- `usage_events`
- `usage_rollups`

### Billing
- `payment_customers`
- `payment_events`
- `invoices`
- `refund_records`
- `webhook_events`

### Integrations
- `integration_providers`
- `integration_versions`
- `integration_credentials` (encrypted/server-only)
- `user_connections`
- `user_connection_accounts`
- `integration_events`
- `integration_health_checks`

### AI operations
- `ai_providers`
- `ai_models`
- `ai_model_entitlements`
- `prompt_templates`
- `prompt_template_versions`
- `ai_operations`
- `ai_operation_attempts`

### Operations and governance
- `audit_logs`
- `feature_flags`
- `announcements`
- `support_cases`
- `background_jobs`
- `system_incidents`
- `api_keys`
- `webhook_endpoints`
- `webhook_deliveries`

These are conceptual names, not an instruction to create every table blindly. First inspect the repository and Supabase schema, map existing tables, identify gaps, then propose a migration plan. Use foreign keys, indexes, constraints, idempotency keys, timestamps, and appropriate retention. Use Supabase Vault or server-side secret storage patterns for credentials where suitable.

### RLS and server-side policy
- Every table containing user/workspace data must have explicit RLS policies.
- Users can only access their own records and records belonging to workspaces they are authorized to access.
- Platform administrative access must be granted through server-verified role/permission checks.
- Do not grant broad `service_role` access to the browser.
- Do not rely on client-provided user IDs to authorize data access.
- Test cross-user and cross-workspace isolation.
- Keep sensitive credential tables inaccessible to normal user sessions.
- Use secure server/Edge Function endpoints for privileged operations.

---

## 6. Visual and interaction design

- Premium, clean, restrained, modern software aesthetic.
- Dark graphite/black foundation, white text, subtle silver borders and restrained accent color.
- Avoid bright blue/purple/cyan gradients and clutter.
- Use consistent spacing, typography, iconography, buttons, cards, tables, forms, and modal patterns.
- Real provider logos, not generic hand-drawn substitutes where official assets exist.
- Responsive desktop and mobile layouts.
- On mobile, preserve usability without introducing an unrequested navigation pattern.
- Tables need search, filters, sorting, pagination, loading, empty, error, and success states.
- Forms need validation, unsaved-change handling, and clear feedback.
- Destructive actions need appropriate confirmation and recovery options.
- All interactive elements must be wired to real actions.
- Do not leave placeholder buttons, fake charts, static counters, or pretend status labels.

---

## 7. Technical and production requirements

1. Inspect the current repository, branches, routes, components, tests, and Supabase schema before changing anything.
2. Identify what is already implemented and what is missing. Reuse working components and flows.
3. Do not rebuild unrelated areas or regress existing landing-page navigation/composer.
4. Follow the existing framework and project conventions; do not introduce a new stack without approval.
5. Use tests before and after behavior changes. Add unit, integration, RLS/security, and browser tests as appropriate.
6. Use migrations for schema changes. Never silently mutate production data.
7. Validate payment webhooks, verify signatures, enforce idempotency, and reconcile entitlements.
8. Enforce credits and permissions server-side.
9. Add structured logging, monitoring, request IDs, and actionable error reporting.
10. Add loading, empty, error, retry, and success states.
11. Check mobile responsiveness and accessibility, including keyboard navigation and contrast.
12. Run type checking, linting, tests, and production build.
13. Review changed files and migration effects.
14. Report exactly what works, what remains, and what is blocked by missing credentials or provider approval.
15. Do not claim production readiness based only on a successful frontend build.
16. Do not merge pull requests, change production settings, or deploy without explicit owner approval.
17. Never put secret keys in source control, client bundles, screenshots, logs, or generated documentation.

---

## 8. Implementation phases

### Phase 0 — Discovery and gap analysis
- Inspect repository, current routes, existing components, integrations, billing code, auth, Supabase schema, RLS, environment variables, tests, and deployment configuration.
- Produce an implementation inventory: working, partial, missing, broken, security risk.
- Identify duplicate or conflicting sources of truth.
- Do not modify code in this phase.
- Deliver architecture diagram, route map, data map, risks, and phased estimate.

### Phase 1 — Secure foundation
- Server-side owner authorization and permission model.
- RLS review and tests.
- Audit log foundation.
- Secure secret handling.
- Shared admin layout and protected route.
- No new commercial pricing decisions.

### Phase 2 — Owner core
- Overview using real metrics.
- User/account search and detail.
- Plans and entitlements configuration (values remain owner-defined).
- Credit ledger and owner adjustment workflows (amounts/rates remain undecided).
- Feature flags and audit history.

### Phase 3 — User credit experience
- Persistent credit balance in AI chat.
- Cost preview and post-operation usage receipt.
- Credit history and low-balance warnings.
- Server-side atomic deductions, reservations if needed, refunds/reversals, and idempotency.
- Billing and top-up entry points only when payment flow is configured and tested.

### Phase 4 — Integration control plane
- Owner provider catalogue and secure credential management.
- User connector catalogue and genuine OAuth/API connection workflows.
- Test/reconnect/disconnect, scopes, health, errors, and usage.
- Genuine provider logos and official documentation links.

### Phase 5 — Billing and analytics
- Payment provider integration.
- Checkout, subscriptions, invoices, refunds, webhook processing, reconciliation.
- Revenue, usage, cost and retention reporting based on real events.

### Phase 6 — AI operations, API and support
- Model/provider configuration, model entitlements, prompt versioning.
- API keys, webhooks, rate limits and developer documentation.
- Support workflows, notifications, incident tools, background job monitoring.

### Phase 7 — Marketplace and expansion
- Third-party integration submissions and approval.
- Templates/components marketplace.
- Team collaboration and advanced workspace administration.
- Custom domains, advanced deployments, and developer ecosystem.

---

## 9. Master implementation prompt

Copy the prompt below into the coding agent connected to the AigoBuild repository:

> You are the senior product engineer and security architect responsible for AigoBuild. Your task is to turn the existing AigoBuild codebase into a production-grade AI website and web-application builder with a secure Owner Control Center and a polished customer workspace.
>
> First inspect the entire existing repository, current branches and routes, existing authentication, Supabase schema and RLS policies, integrations, billing/credits implementation, tests, and Vercel configuration. Do not assume previous feature claims are correct until you verify them in code and through tests. Produce a gap analysis before implementation.
>
> Preserve existing working features. Do not alter the landing-page menu/navigation, existing AI prompt composer, or approved brand logo while implementing unrelated dashboard work. Do not reposition AigoBuild as a Telegram Mini App builder. Use the existing stack and conventions.
>
> Build a separate owner-only Control Center with: Overview; Users & Accounts; Roles & Permissions; Plans & Entitlements; Credits & Usage; Payments & Billing; Integrations & Connectors; AI Providers & Models; API Keys & Webhooks; Analytics & Costs; Projects & Deployments; Feature Flags; Notifications; Support & Operations; Security & Audit; Branding & Platform Settings. Include future marketplace capabilities as a later phase, not as a fake initial feature.
>
> The owner must control plans, pricing, credit allowances, operation costs, packages, limits, provider availability, API integrations, and feature access. Do not invent or hardcode final prices, credit amounts, cost rates, currencies, trial durations, or expiry rules. Leave those as configurable settings awaiting owner decisions. The credit design is hybrid: subscription-included credits plus optional purchased credits.
>
> Users must see their credit balance persistently in the AI chat. Show estimated cost before chargeable operations and actual cost after completion. Provide usage history, low-credit warnings, insufficient-credit protection, and clear top-up/upgrade paths when enabled. All balance checks and deductions must be server-side, atomic, auditable, and idempotent. Do not trust browser state or profile preferences as the credit source of truth.
>
> Owner-managed integrations are the first release. The owner can add, test, enable, disable, configure scopes, OAuth endpoints, callbacks, provider credentials, plan access, rate limits, health checks, and provider metadata. Users can browse connectors, understand permissions, connect their own accounts securely, test, reconnect, and disconnect. Support platform credentials and user-owned credentials as distinct credential types. Never expose platform secrets to the browser. Use genuine provider logos and respect brand guidelines; use neutral fallbacks when official assets are unavailable. Third-party developer submissions are a future approved phase.
>
> Use Supabase Auth for identity, RLS for tenant/user data isolation, and server-verified authorization for every privileged action. Frontend route guards are not security. Never trust client-supplied role, balance, subscription, or entitlement values. Store provider/payment secrets only server-side using an appropriate secure secret store. Maintain append-only audit records for privileged actions. Require reasons and confirmations for sensitive changes.
>
> Inspect existing tables and components before creating new ones. Reuse and safely migrate existing structures; do not create duplicate sources of truth. Add migrations, constraints, indexes, and tests. Test both permitted and denied RLS access, cross-user isolation, owner permissions, credit concurrency/idempotency, webhook signatures/idempotency, and integration credential secrecy.
>
> Build a premium, restrained dark graphite/black UI with white and subtle silver accents. Avoid loud blue, purple, cyan, and generic neon gradients. Make every button and control functional. No fake metrics, fake connected states, fake payments, placeholder buttons, or static charts presented as live data. Include responsive layouts and complete loading, empty, error, retry, and success states.
>
> Work in phases. Start with discovery and a written gap analysis; do not change code until the owner approves the plan. Then implement the secure foundation, owner core, user credit experience, integration control plane, billing, analytics, AI operations, and future marketplace in that order. Run type checks, lint, unit/integration/security/browser tests, and production build. Report evidence and remaining blockers honestly.
>
> Do not merge a pull request, alter production configuration, or deploy without explicit owner approval. Never commit secrets. Do not claim a feature is complete unless it is implemented, connected to real backend behavior, and verified.

---

## 10. Copy-ready phase prompts

### Prompt A — Discovery only
> Inspect the AigoBuild repository and Supabase project without modifying anything. Map all existing routes, components, auth flows, integrations, billing/credit logic, database tables, RLS policies, tests, and Vercel configuration. Verify which features actually work. Return a gap analysis grouped into working, partial, missing, broken, and security risk. Identify reusable code and the smallest safe migration plan. Do not edit files, run destructive SQL, merge, or deploy.

### Prompt B — Owner security foundation
> Implement the owner authorization foundation only after the discovery plan is approved. Add server-verified owner/staff permissions, protected owner routes, least-privilege permission checks, RLS policies, audit logging, and tests for allowed and denied access. Do not rely on frontend-only route hiding or editable profile metadata. Keep all secrets server-side. Do not build the full dashboard until the security foundation passes tests.

### Prompt C — Owner Control Center
> Build the owner dashboard using the approved navigation and real backend data. Implement Overview, Users, Plans, Credits, Integrations, AI Providers, Billing, Analytics, Feature Flags, Security/Audit, Support, and Platform Settings as phased modules. Every action must be authorized server-side, validated, auditable, and backed by real data. Include search, filters, pagination, empty/loading/error states, and confirmation for risky operations. Do not invent values or fake functionality.

### Prompt D — Credits in AI chat
> Implement a secure hybrid credit ledger. Display the live authoritative balance in the AI chat header, estimate costs before operations, show actual costs after completion, and provide usage history and low-balance warnings. Enforce all reservations/deductions/refunds server-side with atomic transactions and idempotency. Prevent duplicate charges on retries and concurrent requests. Keep all credit amounts, operation rates, expiry, rollover, and package prices configurable and unset until owner approval. Add tests for concurrency, insufficient balance, failures, cancellations, retries, and reversals.

### Prompt E — Integrations and connectors
> Build owner-managed integration administration and the customer connector catalogue. Owners can add and configure providers, official branding, auth methods, OAuth scopes, callback URLs, server-side credentials, plan access, usage limits, health checks, and enable/disable status. Users can securely connect their own accounts, see requested permissions, test/reconnect/disconnect, and view real connection status. Support multiple accounts where the provider allows it. Do not expose platform secrets. Do not display fake connected states. Use genuine provider logos where permitted.

### Prompt F — Billing and plans
> Build owner-configurable plans, entitlements, checkout, subscription lifecycle, invoices, refunds, and payment reconciliation. Use verified, idempotent webhooks and server-side entitlement updates. Keep prices, currencies, billing intervals, allowances, trials, and payment provider choices configurable and awaiting owner approval. Never store raw card details. Show payment configuration as inactive until credentials and end-to-end tests are verified.

### Prompt G — Production verification
> Audit the completed AigoBuild changes. Run type checks, lint, unit tests, integration tests, RLS tests, credit ledger tests, webhook tests, and browser tests on mobile and desktop. Verify every visible action, loading/error/empty state, owner permission, user isolation, secret boundary, payment state, credit charge, and connector status. Inspect migrations and deployment configuration. Produce a release report with test evidence, known limitations, and rollback steps. Do not merge or deploy without explicit owner approval.

---

## 11. Acceptance checklist

A feature is not complete until the relevant items pass:

- [ ] Owner routes are inaccessible to normal users, including direct API requests.
- [ ] Staff permissions are granular and server-enforced.
- [ ] All owner mutations create audit events.
- [ ] Users cannot access another user's or workspace's data.
- [ ] No secret is exposed in browser code, network responses, logs, or source control.
- [ ] Plans and entitlements are authoritative server-side.
- [ ] Credit balances are ledger-backed and server-enforced.
- [ ] Duplicate requests cannot double-charge credits.
- [ ] Failed operations follow a documented refund/reversal policy.
- [ ] AI chat displays balance, estimated cost, and actual cost.
- [ ] Owner can configure credit rules without editing source code.
- [ ] User connectors use real OAuth/API workflows and accurate states.
- [ ] Platform credentials and user credentials are separated.
- [ ] Payment webhooks are signature-verified and idempotent.
- [ ] Metrics are sourced from real data and have clear date ranges.
- [ ] Search, filters, pagination, and exports are permissioned.
- [ ] All screens have loading, empty, error, and success states.
- [ ] Mobile and desktop layouts are usable.
- [ ] Tests, type checks, lint, and production build pass.
- [ ] Production deployment and PR merge have explicit approval.

---

## 12. Research references

The following public sources informed the recommended owner-console capabilities and security patterns. Use official documentation for implementation details and verify current provider requirements before integration.

1. [PoliteTech — The SaaS Admin Console: Internal Tools Your Team Needs Before Customers Arrive](https://politetechsoftware.com/insights/saas-admin-console/) — customer lookup, support roles, entitlements, audit trail, and read-only customer views.
2. [WebDesignK — SaaS Admin Dashboard Design: Features, Roles & Safeguards](https://webdesignk.com/blog/saas-admin-dashboard-design-the-features-every-product-needs) — role permissions, audit events, impersonation safeguards, and operational dashboard design.
3. [Dev Paragon — Building the SaaS Admin Panel Right](https://devparagon.com/blog/building-the-saas-admin-panel-scope-structure-tradeoffs) — practical sequencing of account management, billing operations, audit trails, and admin workflows.
4. [BetterCloud — SaaSOps Mini Checklist](https://www.bettercloud.com/monitor/the-saasops-mini-checklist-managing-and-securing-your-enterprise-saas-applications/) — SaaS inventory, identity, app connections, and audit visibility.
5. [Supabase — Production Security Checklist](https://supabase.com/docs/guides/security/production-checklist) — production security, database access, RLS, and project hardening.
6. [AWS — SaaS Architecture Fundamentals](https://docs.aws.amazon.com/whitepapers/latest/saas-architecture-fundamentals/saas-architecture-fundamentals.html) — tenant isolation, identity, billing, metrics, and SaaS administration.
7. [Fabrix — AI Administration Overview](https://docs.fabrix.ai/ai_fabric/ai_administration/ai_administration/) — AI model, tool, prompt, agent, lifecycle, and observability administration.
8. [Replit — AI billing documentation](https://docs.replit.com/billing/about-usage-based-billing) — usage visibility and billing concepts; verify the current documentation path before implementation.
9. [Lovable documentation](https://docs.lovable.dev/) — reference for AI builder credit/usage experience; verify current credit rules and UI before copying behavior.
10. [Stripe documentation](https://docs.stripe.com/) — official billing, checkout, subscriptions, and webhook implementation guidance.
11. [OWASP Logging Cheat Sheet](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) — security event logging and audit design.

**Research note:** Third-party articles are design/architecture references, not proof that AigoBuild already has those capabilities. Confirm current official vendor documentation, pricing, API scopes, and terms before implementation.

---

## 13. Decisions intentionally left open

Do not silently decide these:
- Final plan names and prices.
- Currency and billing intervals.
- Monthly credit allowances.
- Credit cost per build, edit, model, image, or operation.
- Credit package prices and sizes.
- Credit expiry, rollover, and consumption priority.
- Trial availability and duration.
- Payment providers to activate.
- Owner/staff email allowlist and delegated staff roles.
- Whether to introduce customer-side team billing in the first release.
- Whether third-party developers can submit integrations in a later marketplace.
- Whether external public API access is included in the first commercial release.

**Recommended next action:** perform Phase 0 discovery, verify the existing code and Supabase schema, then present a gap analysis and implementation plan for owner approval.
