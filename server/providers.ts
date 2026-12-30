import { GoogleGenAI } from '@google/genai';
import {
  sanitizePostHogHost,
  validatePublicHttpsUrl,
  validateSupabaseProjectUrl,
} from './validators.ts';

export type ProviderCategory =
  | 'Development'
  | 'Database and Backend'
  | 'Google Workspace'
  | 'Communication'
  | 'Productivity'
  | 'AI'
  | 'Payments'
  | 'Design & Analytics'
  | 'Automation';

export interface ProviderFieldSpec {
  key: string;
  label: string;
  placeholder: string;
  type: 'text' | 'password' | 'url';
  required: boolean;
  helper?: string;
}

export interface ConnectorCatalogItem {
  id: string;
  name: string;
  category: ProviderCategory;
  description: string;
  setupInstructions: string[];
  scopes: string[];
  fields: ProviderFieldSpec[];
  docsUrl: string;
  authMethod: 'API Key' | 'OAuth 2.0' | 'Access Token' | 'Webhook';
  requiresOAuthSetup?: boolean;
  supportsMultipleAccounts?: boolean;
  aiCapabilities: string[];
  highlights: string[];
}

export const CONNECTOR_CATALOG: ConnectorCatalogItem[] = [
  // =========================================================================
  // DEVELOPMENT
  // =========================================================================
  {
    id: 'github',
    name: 'GitHub',
    category: 'Development',
    description: 'Sync generated source files, inspect repositories, review issues, and push commits.',
    setupInstructions: [
      'Open GitHub Settings → Developer settings → Personal access tokens (fine-grained or classic).',
      'Grant repository read/write contents and issues read access for the repos you want AigoBuild to manage.',
      'Paste the token below; AigoBuild verifies it live against api.github.com/user before saving.',
    ],
    scopes: ['repo:read', 'repo:contents:write', 'issues:read'],
    docsUrl: 'https://docs.github.com/en/authentication/keeping-your-account-and-data-secure/managing-your-personal-access-tokens',
    authMethod: 'Access Token',
    supportsMultipleAccounts: true,
    aiCapabilities: ['List repositories', 'Review open issues', 'Sync generated files'],
    highlights: [
      'Displays verified GitHub login, email, and real profile avatar',
      'Supports multiple GitHub accounts (personal & organization tokens)',
      'Inspects OAuth scopes reported by GitHub API headers',
    ],
    fields: [
      {
        key: 'token',
        label: 'Personal Access Token',
        placeholder: 'ghp_... or github_pat_...',
        type: 'password',
        required: true,
        helper: 'Encrypted with AES-256-GCM on the server and never sent to the browser.',
      },
    ],
  },
  {
    id: 'vercel',
    name: 'Vercel',
    category: 'Development',
    description: 'Deploy AigoBuild projects to Vercel and inspect live build status, logs, env vars, and domains.',
    setupInstructions: [
      'Open Vercel Account Settings → Tokens and create a scoped access token.',
      'Copy the token below; AigoBuild validates it live against api.vercel.com/v2/user.',
      'Optionally enter a Team ID when deploying under a Vercel team.',
    ],
    scopes: ['deployments:write', 'deployments:read', 'env:write', 'domains:write'],
    docsUrl: 'https://vercel.com/docs/rest-api',
    authMethod: 'Access Token',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Inspect deployment status', 'Check build logs', 'Deploy project builds (with confirmation)'],
    highlights: [
      'Shows verified Vercel username, name, and email after connection',
      'Direct project deployments with real-time build log inspection',
      'Supports multiple personal or team Vercel tokens',
    ],
    fields: [
      {
        key: 'token',
        label: 'Vercel Access Token',
        placeholder: 'vercel_...',
        type: 'password',
        required: true,
      },
      {
        key: 'teamId',
        label: 'Team ID (optional)',
        placeholder: 'team_...',
        type: 'text',
        required: false,
      },
    ],
  },
  {
    id: 'gitlab',
    name: 'GitLab',
    category: 'Development',
    description: 'Connect GitLab to inspect accessible repositories, merge activity, and project metadata.',
    setupInstructions: [
      'In GitLab, open Preferences → Access Tokens.',
      'Create a token with read_api scope (or api for full workflows).',
      'AigoBuild verifies the token live against gitlab.com/api/v4/user.',
    ],
    scopes: ['read_user', 'read_api'],
    docsUrl: 'https://docs.gitlab.com/ee/api/rest/',
    authMethod: 'Access Token',
    supportsMultipleAccounts: true,
    aiCapabilities: ['List accessible GitLab projects', 'Inspect repository metadata'],
    highlights: [
      'Shows verified GitLab username, email, and real avatar',
      'Read-only repository discovery inside AI Workspace',
      'Encrypted server-side storage with instant revocation',
    ],
    fields: [
      {
        key: 'token',
        label: 'GitLab Personal Access Token',
        placeholder: 'glpat-...',
        type: 'password',
        required: true,
      },
    ],
  },
  {
    id: 'auth',
    name: 'Clerk Auth',
    category: 'Development',
    description: 'Verify external user directory connectivity via Clerk Backend API.',
    setupInstructions: [
      'In the Clerk Dashboard, open Configure → API Keys.',
      'Copy your Secret Key and paste it below for live verification against api.clerk.com.',
    ],
    scopes: ['users:read'],
    docsUrl: 'https://clerk.com/docs/reference/backend-api',
    authMethod: 'API Key',
    aiCapabilities: ['Reference auth configuration'],
    highlights: [
      'Detects test vs. live environment automatically',
      'Verifies read access against Clerk users API',
      'Credentials stored encrypted server-side',
    ],
    fields: [
      {
        key: 'secretKey',
        label: 'Clerk Secret Key',
        placeholder: 'sk_test_... or sk_live_...',
        type: 'password',
        required: true,
      },
    ],
  },

  // =========================================================================
  // DATABASE AND BACKEND
  // =========================================================================
  {
    id: 'supabase',
    name: 'Supabase',
    category: 'Database and Backend',
    description: 'Connect a Postgres project for schema inspection, table creation, relationships, and record CRUD.',
    setupInstructions: [
      'In your Supabase project dashboard, open Project Settings → API.',
      'Copy your Project URL (https://<ref>.supabase.co) and your anon or service_role API key.',
      'Optionally add a Supabase Management Personal Access Token to enable CREATE TABLE DDL.',
    ],
    scopes: ['rest:read', 'rest:write', 'schema:inspect', 'management:ddl (optional)'],
    docsUrl: 'https://supabase.com/docs/guides/api',
    authMethod: 'API Key',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Inspect database tables & schemas', 'Read table relationships', 'Guide queries & migrations'],
    highlights: [
      'Full schema introspection and live record editing',
      'Supports connecting multiple Supabase projects per workspace',
      'Validates HTTPS project URL and blocks private IP ranges',
    ],
    fields: [
      {
        key: 'projectUrl',
        label: 'Project URL',
        placeholder: 'https://your-project-ref.supabase.co',
        type: 'url',
        required: true,
      },
      {
        key: 'apiKey',
        label: 'API Key (anon or service_role)',
        placeholder: 'eyJ... or sb_secret_...',
        type: 'password',
        required: true,
        helper: 'Use a service_role key only in private workspaces where RLS bypass is intended.',
      },
      {
        key: 'managementToken',
        label: 'Management Access Token (optional)',
        placeholder: 'sbp_...',
        type: 'password',
        required: false,
        helper: 'Required only for creating new tables via SQL DDL inside the Database Manager.',
      },
    ],
  },
  {
    id: 'firebase',
    name: 'Firebase',
    category: 'Database and Backend',
    description: 'Link a Firebase project by verifying its Web API key against Google Identity Toolkit.',
    setupInstructions: [
      'Open the Firebase Console → Project Settings → General.',
      'Copy your Project ID and Web API Key.',
      'AigoBuild verifies the Web API Key live before saving your connection.',
    ],
    scopes: ['project:identify', 'auth:config:read'],
    docsUrl: 'https://firebase.google.com/docs/web/setup',
    authMethod: 'API Key',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Reference Firebase project configuration', 'Guide Firestore rules & Auth setup'],
    highlights: [
      'Live verification against Google Identity Toolkit endpoint',
      'Keeps project config scoped per workspace or project',
      'Supports linking multiple Firebase projects',
    ],
    fields: [
      {
        key: 'projectId',
        label: 'Firebase Project ID',
        placeholder: 'my-app-prod',
        type: 'text',
        required: true,
      },
      {
        key: 'apiKey',
        label: 'Firebase Web API Key',
        placeholder: 'AIzaSy...',
        type: 'password',
        required: true,
      },
    ],
  },
  {
    id: 'storage',
    name: 'Supabase Storage',
    category: 'Database and Backend',
    description: 'Inspect and verify object storage buckets attached to your Supabase project.',
    setupInstructions: [
      'Copy your Supabase Project URL and API key from Project Settings → API.',
      'AigoBuild verifies bucket listing against /storage/v1/bucket.',
    ],
    scopes: ['buckets:read'],
    docsUrl: 'https://supabase.com/docs/guides/storage',
    authMethod: 'API Key',
    aiCapabilities: ['Inspect storage bucket inventory'],
    highlights: [
      'Verifies active storage buckets and project ref',
      'Validates HTTPS Supabase host strictly',
      'Pairs with Supabase Database Manager',
    ],
    fields: [
      {
        key: 'projectUrl',
        label: 'Supabase Project URL',
        placeholder: 'https://your-project-ref.supabase.co',
        type: 'url',
        required: true,
      },
      {
        key: 'apiKey',
        label: 'API Key',
        placeholder: 'eyJ...',
        type: 'password',
        required: true,
      },
    ],
  },

  // =========================================================================
  // GOOGLE WORKSPACE
  // =========================================================================
  {
    id: 'gmail',
    name: 'Gmail',
    category: 'Google Workspace',
    description: 'Read recent inbox messages, summarize email threads, and verify your Google account identity.',
    setupInstructions: [
      'Click "Connect with Google" and approve read-only Gmail and profile access.',
      'Your Google access token is kept strictly in browser memory and cleared on sign-out.',
      'AigoBuild displays the Gmail logo separately from your real Google profile picture and email address.',
    ],
    scopes: ['gmail.readonly', 'userinfo.email', 'userinfo.profile'],
    docsUrl: 'https://developers.google.com/gmail/api/guides',
    authMethod: 'OAuth 2.0',
    requiresOAuthSetup: false,
    aiCapabilities: ['Summarize recent emails', 'Extract project specs from inbox threads'],
    highlights: [
      'Live read-only inbox preview using your Google account',
      'Real Google profile picture and email address shown separately',
      'Token stays strictly in browser memory — never saved server-side',
    ],
    fields: [],
  },
  {
    id: 'gdrive',
    name: 'Google Drive',
    category: 'Google Workspace',
    description: 'Browse Drive files and attach requirements, specs, and images straight into AigoBuild AI.',
    setupInstructions: [
      'Click "Connect with Google" and approve read-only Drive and profile access.',
      'Your Google access token stays strictly in browser memory and clears on sign-out.',
      'Pick files from Google Drive directly inside the AI Workspace composer.',
    ],
    scopes: ['drive.readonly', 'userinfo.email', 'userinfo.profile'],
    docsUrl: 'https://developers.google.com/drive/api/guides/about-sdk',
    authMethod: 'OAuth 2.0',
    requiresOAuthSetup: false,
    aiCapabilities: ['Search Drive files', 'Read project requirements & assets into prompts'],
    highlights: [
      'Live Drive file browsing and search inside AigoBuild',
      'Attach Docs, Sheets, text files, and images into prompts',
      'Token stays strictly in browser memory — never saved server-side',
    ],
    fields: [],
  },
  {
    id: 'gdocs',
    name: 'Google Docs',
    category: 'Google Workspace',
    description: 'Browse and export your Google Docs as plain text directly into AI Workspace prompts.',
    setupInstructions: [
      'Uses your approved read-only Google Drive session to list Google Docs files.',
      'No additional permissions required — documents are exported on demand into your prompt context.',
    ],
    scopes: ['drive.readonly', 'userinfo.email', 'userinfo.profile'],
    docsUrl: 'https://developers.google.com/docs/api/guides/overview',
    authMethod: 'OAuth 2.0',
    requiresOAuthSetup: false,
    aiCapabilities: ['List Google Docs', 'Export document text into AI context'],
    highlights: [
      'Uses your live Google Workspace session with read-only access',
      'Exports Google Docs straight into Build or Plan prompts',
      'Token stays strictly in browser memory — never saved server-side',
    ],
    fields: [],
  },
  {
    id: 'gsheets',
    name: 'Google Sheets',
    category: 'Google Workspace',
    description: 'List Google Sheets and export structured CSV data into AigoBuild AI workflows.',
    setupInstructions: [
      'Uses your approved read-only Google Drive session to list Google Sheets files.',
      'No additional permissions required — spreadsheets export cleanly as CSV on demand.',
    ],
    scopes: ['drive.readonly', 'userinfo.email', 'userinfo.profile'],
    docsUrl: 'https://developers.google.com/sheets/api/guides/concepts',
    authMethod: 'OAuth 2.0',
    requiresOAuthSetup: false,
    aiCapabilities: ['List Google Sheets', 'Export CSV data into AI prompts'],
    highlights: [
      'Uses your live Google Workspace session with read-only access',
      'Exports Sheets tables cleanly as CSV context for dashboards & apps',
      'Token stays strictly in browser memory — never saved server-side',
    ],
    fields: [],
  },
  {
    id: 'gcalendar',
    name: 'Google Calendar',
    category: 'Google Workspace',
    description: 'Read upcoming calendar events and scheduling context for planning workflows.',
    setupInstructions: [
      'Google Calendar read-only permission (`calendar.readonly`) is not yet enabled on this app.',
      'Enable Google Calendar OAuth scope in AI Studio before connecting to avoid unauthorized requests.',
    ],
    scopes: ['calendar.readonly'],
    docsUrl: 'https://developers.google.com/calendar/api/guides/overview',
    authMethod: 'OAuth 2.0',
    requiresOAuthSetup: true,
    aiCapabilities: ['Read upcoming events (requires calendar.readonly setup)'],
    highlights: [
      'Least-privilege read-only calendar scope required',
      'Never fakes connected state or calendar events before setup',
    ],
    fields: [],
  },

  // =========================================================================
  // COMMUNICATION
  // =========================================================================
  {
    id: 'slack',
    name: 'Slack',
    category: 'Communication',
    description: 'Verify a Slack bot token for workspace alerts, build notifications, and team updates.',
    setupInstructions: [
      'Create a Slack app at api.slack.com/apps and install it to your workspace.',
      'Copy the Bot User OAuth Token (xoxb-...) from OAuth & Permissions.',
      'AigoBuild verifies connectivity live against slack.com/api/auth.test.',
    ],
    scopes: ['auth:test', 'chat:write'],
    docsUrl: 'https://api.slack.com/methods/auth.test',
    authMethod: 'Access Token',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Verify Slack workspace identity', 'Draft notifications (confirm before send)'],
    highlights: [
      'Live verification reports connected workspace team and bot user',
      'Encrypted token storage — never exposed in frontend code',
      'Supports instant disconnect and scope review',
    ],
    fields: [
      {
        key: 'botToken',
        label: 'Bot User OAuth Token',
        placeholder: 'xoxb-...',
        type: 'password',
        required: true,
      },
    ],
  },
  {
    id: 'discord',
    name: 'Discord',
    category: 'Communication',
    description: 'Connect a Discord bot account to verify identity for release announcements and community tools.',
    setupInstructions: [
      'Open the Discord Developer Portal → Applications → Bot.',
      'Generate or copy your Bot Token and paste it below.',
      'AigoBuild verifies the bot identity against discord.com/api/v10/users/@me.',
    ],
    scopes: ['bot:identify'],
    docsUrl: 'https://discord.com/developers/docs/reference',
    authMethod: 'Access Token',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Verify bot identity & release webhook readiness'],
    highlights: [
      'Shows verified bot username and real Discord avatar if configured',
      'Encrypted server-side storage with instant revocation',
      'Validates token strictly against Discord API v10',
    ],
    fields: [
      {
        key: 'botToken',
        label: 'Discord Bot Token',
        placeholder: 'Paste bot token…',
        type: 'password',
        required: true,
      },
    ],
  },
  {
    id: 'email',
    name: 'Resend Email',
    category: 'Communication',
    description: 'Connect Resend for verified transactional emails, domain checks, and workspace alerts.',
    setupInstructions: [
      'Open your Resend dashboard → API Keys and create a key.',
      'AigoBuild verifies connectivity against api.resend.com/domains.',
    ],
    scopes: ['domains:read', 'emails:send'],
    docsUrl: 'https://resend.com/docs/api-reference/introduction',
    authMethod: 'API Key',
    aiCapabilities: ['Verify sending domains'],
    highlights: [
      'Live domain count verification on connect',
      'Built for transactional app emails and notifications',
      'Credentials encrypted at rest server-side',
    ],
    fields: [
      {
        key: 'apiKey',
        label: 'Resend API Key',
        placeholder: 're_...',
        type: 'password',
        required: true,
      },
    ],
  },

  // =========================================================================
  // PRODUCTIVITY
  // =========================================================================
  {
    id: 'notion',
    name: 'Notion',
    category: 'Productivity',
    description: 'Read shared Notion pages and product documentation to inform AigoBuild architecture and builds.',
    setupInstructions: [
      'Create an Internal Integration at notion.so/profile/integrations.',
      'Share the pages or databases you want AigoBuild to read with your integration.',
      'Paste the integration token below; AigoBuild verifies it against api.notion.com/v1/users/me.',
    ],
    scopes: ['pages:read', 'search:read'],
    docsUrl: 'https://developers.notion.com/docs/authorization',
    authMethod: 'Access Token',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Search shared Notion pages', 'Read page titles into build context'],
    highlights: [
      'Displays verified Notion bot name and avatar when provided',
      'Reads only pages explicitly shared with the integration',
      'Encrypted server-side storage with one-click revoke',
    ],
    fields: [
      {
        key: 'token',
        label: 'Notion Integration Token',
        placeholder: 'ntn_... or secret_...',
        type: 'password',
        required: true,
      },
    ],
  },
  {
    id: 'linear',
    name: 'Linear',
    category: 'Productivity',
    description: 'Connect Linear to read your assigned issues, backlog items, and engineering tasks in AI chat.',
    setupInstructions: [
      'Open Linear Settings → Account → Security & Access → Personal API keys.',
      'Create a key and paste it below; AigoBuild verifies it against api.linear.app/graphql.',
    ],
    scopes: ['read:viewer', 'read:issues'],
    docsUrl: 'https://developers.linear.app/docs/graphql/working-with-the-graphql-api',
    authMethod: 'API Key',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Read recent issues and tasks', 'Pull issue specs into Plan or Build mode'],
    highlights: [
      'Shows verified Linear name, email, and real avatar',
      'Live read-only task lookup inside AI Workspace composer',
      'Encrypted server-side storage with instant disconnect',
    ],
    fields: [
      {
        key: 'apiKey',
        label: 'Linear Personal API Key',
        placeholder: 'lin_api_...',
        type: 'password',
        required: true,
      },
    ],
  },
  {
    id: 'trello',
    name: 'Trello',
    category: 'Productivity',
    description: 'Connect Trello to inspect boards and cards for task-driven application building.',
    setupInstructions: [
      'Visit trello.com/power-ups/admin to generate your API key and authorize a read token.',
      'AigoBuild verifies both values live against api.trello.com/1/members/me.',
    ],
    scopes: ['read:member', 'read:boards'],
    docsUrl: 'https://developer.atlassian.com/cloud/trello/rest/',
    authMethod: 'API Key',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Verify Trello account & read board names'],
    highlights: [
      'Shows verified Trello name, username, and real avatar',
      'Encrypted credential storage — never returned to browser',
    ],
    fields: [
      {
        key: 'apiKey',
        label: 'Trello API Key',
        placeholder: 'Paste Trello API key…',
        type: 'text',
        required: true,
      },
      {
        key: 'token',
        label: 'Trello Token',
        placeholder: 'ATTA...',
        type: 'password',
        required: true,
      },
    ],
  },

  // =========================================================================
  // AI
  // =========================================================================
  {
    id: 'groq',
    name: 'Groq',
    category: 'AI',
    description: 'Powers AigoBuild Free Auto mode with ultra-fast open-weight models (Llama 3.3, GPT-OSS, Llama 3.1).',
    setupInstructions: [
      'Open console.groq.com → API Keys and create a key.',
      'Paste it below or configure GROQ_API_KEY in server environment secrets.',
      'AigoBuild verifies it live against api.groq.com/openai/v1/models before saving.',
    ],
    scopes: ['models:read', 'chat:completions'],
    docsUrl: 'https://console.groq.com/docs/models',
    authMethod: 'API Key',
    aiCapabilities: ['Powers Free Auto mode (no paid fallback)', 'Fast planning, chat, and builds'],
    highlights: [
      'Live API key verification against Groq models endpoint',
      'Supports automatic rate-limit cooldown & multi-model fallback',
      'Encrypted server-side storage — never exposed in browser code',
    ],
    fields: [
      {
        key: 'apiKey',
        label: 'Groq API Key',
        placeholder: 'gsk_...',
        type: 'password',
        required: true,
        helper: 'Encrypted with AES-256-GCM on the server and never sent to the browser.',
      },
    ],
  },
  {
    id: 'openai',
    name: 'OpenAI',
    category: 'AI',
    description: 'Verify your OpenAI API key to connect GPT and reasoning model access for workspace workflows.',
    setupInstructions: [
      'Open platform.openai.com → API keys and generate a scoped secret key.',
      'Paste the key below; AigoBuild verifies it live against api.openai.com/v1/models before saving.',
      'Credentials are encrypted server-side with AES-256-GCM and never returned to the browser.',
    ],
    scopes: ['models:read'],
    docsUrl: 'https://platform.openai.com/docs/api-reference',
    authMethod: 'API Key',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Verify accessible OpenAI models'],
    highlights: [
      'Live API key verification against OpenAI models endpoint',
      'Reports total accessible model count after verification',
      'Encrypted server-side storage with one-click revoke',
    ],
    fields: [
      {
        key: 'apiKey',
        label: 'OpenAI API Key',
        placeholder: 'sk-proj-...',
        type: 'password',
        required: true,
        helper: 'Use a project-scoped key with minimal permissions.',
      },
    ],
  },
  {
    id: 'gemini',
    name: 'Google Gemini',
    category: 'AI',
    description: 'Server-side AI planning and code generation powered by Gemini Interactions API.',
    setupInstructions: [
      'Configure GEMINI_API_KEY in AI Studio Settings → Secrets for the server runtime.',
      'Or enter a workspace-specific Gemini API key here to verify and store it encrypted on the server.',
    ],
    scopes: ['interactions:create'],
    docsUrl: 'https://ai.google.dev/gemini-api/docs',
    authMethod: 'API Key',
    aiCapabilities: ['Powers AigoBuild Plan & Build mode'],
    highlights: [
      'Powers AigoBuild Plan and Build mode file generation',
      'Uses secure server-side calls with zero browser key exposure',
      'Supports workspace override key or server environment secret',
    ],
    fields: [
      {
        key: 'apiKey',
        label: 'Gemini API Key (optional if set in server Secrets)',
        placeholder: 'AIza...',
        type: 'password',
        required: false,
      },
    ],
  },
  {
    id: 'anthropic',
    name: 'Anthropic Claude',
    category: 'AI',
    description: 'Verify your Anthropic API key for Claude model availability inside workspace workflows.',
    setupInstructions: [
      'Open console.anthropic.com → API Keys and create a scoped API key.',
      'AigoBuild verifies it live against api.anthropic.com/v1/models before saving.',
    ],
    scopes: ['models:read'],
    docsUrl: 'https://docs.anthropic.com/en/api/getting-started',
    authMethod: 'API Key',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Verify accessible Claude models'],
    highlights: [
      'Live verification against Anthropic models API',
      'Reports accessible model count after connection',
      'Encrypted server-side storage with instant revocation',
    ],
    fields: [
      {
        key: 'apiKey',
        label: 'Anthropic API Key',
        placeholder: 'sk-ant-...',
        type: 'password',
        required: true,
      },
    ],
  },

  // =========================================================================
  // PAYMENTS
  // =========================================================================
  {
    id: 'stripe',
    name: 'Stripe',
    category: 'Payments',
    description: 'Verify merchant account connectivity for subscription billing and checkout integration.',
    setupInstructions: [
      'In the Stripe Dashboard, open Developers → API keys.',
      'Prefer a Restricted Key with minimum required read permissions.',
      'AigoBuild verifies the key live against api.stripe.com/v1/account before saving.',
    ],
    scopes: ['account:read'],
    docsUrl: 'https://docs.stripe.com/api',
    authMethod: 'API Key',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Reference merchant account mode (test vs. live)'],
    highlights: [
      'Automatically distinguishes test vs. live merchant mode',
      'Verifies Stripe account ID and country live',
      'Supports least-privilege Restricted Keys',
    ],
    fields: [
      {
        key: 'secretKey',
        label: 'Secret or Restricted Key',
        placeholder: 'rk_test_... or sk_test_...',
        type: 'password',
        required: true,
      },
    ],
  },
  {
    id: 'paypal',
    name: 'PayPal',
    category: 'Payments',
    description: 'Verify PayPal REST API credentials (sandbox or live) for checkout and subscription apps.',
    setupInstructions: [
      'Open developer.paypal.com → Apps & Credentials and create a REST app.',
      'Copy your Client ID and Client Secret below.',
      'Enter "live" for Environment when using production credentials; defaults to "sandbox".',
    ],
    scopes: ['oauth2:token:verify'],
    docsUrl: 'https://developer.paypal.com/api/rest/',
    authMethod: 'OAuth 2.0',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Verify PayPal sandbox/live checkout connectivity'],
    highlights: [
      'Live OAuth client-credentials verification with PayPal API',
      'Supports sandbox and live environments',
      'Encrypted server-side storage — never exposed in browser code',
    ],
    fields: [
      {
        key: 'clientId',
        label: 'PayPal Client ID',
        placeholder: 'A...',
        type: 'text',
        required: true,
      },
      {
        key: 'clientSecret',
        label: 'PayPal Client Secret',
        placeholder: 'E...',
        type: 'password',
        required: true,
      },
      {
        key: 'environment',
        label: 'Environment (sandbox or live)',
        placeholder: 'sandbox',
        type: 'text',
        required: false,
      },
    ],
  },

  // =========================================================================
  // DESIGN & ANALYTICS / AUTOMATION
  // =========================================================================
  {
    id: 'figma',
    name: 'Figma',
    category: 'Design & Analytics',
    description: 'Connect your Figma account to inspect design files, frames, and page structures in AI chat.',
    setupInstructions: [
      'In Figma, go to Settings → Security → Personal access tokens.',
      'Create a token with file read scope and paste it below.',
    ],
    scopes: ['files:read'],
    docsUrl: 'https://www.figma.com/developers/api',
    authMethod: 'Access Token',
    aiCapabilities: ['Import Figma file pages & frames into prompts'],
    highlights: [
      'Displays verified Figma handle, email, and real profile photo',
      'Read-only file inspection scope by default',
      'Direct design reference import inside the AI Workspace',
    ],
    fields: [
      {
        key: 'accessToken',
        label: 'Figma Personal Access Token',
        placeholder: 'figd_...',
        type: 'password',
        required: true,
      },
    ],
  },
  {
    id: 'analytics',
    name: 'PostHog Analytics',
    category: 'Design & Analytics',
    description: 'Connect PostHog US or EU cloud to verify product analytics ingestion settings.',
    setupInstructions: [
      'Copy your PostHog Personal API Key and select your cloud host (US or EU).',
      'AigoBuild validates connectivity against PostHog /api/users/@me/.',
    ],
    scopes: ['project:read'],
    docsUrl: 'https://posthog.com/docs/api',
    authMethod: 'API Key',
    aiCapabilities: ['Verify analytics cloud host & project access'],
    highlights: [
      'Supports PostHog US and EU cloud endpoints',
      'Displays verified account email after live check',
      'Blocks arbitrary or non-PostHog host URLs',
    ],
    fields: [
      {
        key: 'host',
        label: 'Cloud Host',
        placeholder: 'https://us.posthog.com',
        type: 'url',
        required: true,
      },
      {
        key: 'apiKey',
        label: 'Personal API Key',
        placeholder: 'phx_...',
        type: 'password',
        required: true,
      },
    ],
  },
  {
    id: 'automation',
    name: 'Automation Webhooks',
    category: 'Automation',
    description: 'Register a public HTTPS webhook endpoint for Zapier, Make, n8n, or custom automation workflows.',
    setupInstructions: [
      'Create a webhook receiver in Zapier, Make, or your own HTTPS backend.',
      'Paste the HTTPS URL and optional signing secret. Local/private IP addresses are blocked.',
    ],
    scopes: ['webhook:dispatch'],
    docsUrl: 'https://zapier.com/apps/webhook/integrations',
    authMethod: 'Webhook',
    supportsMultipleAccounts: true,
    aiCapabilities: ['Dispatch webhook events (with confirmation)'],
    highlights: [
      'Strict public HTTPS validation blocks localhost and private IP ranges',
      'Optional HMAC signing secret encrypted at rest',
      'Works with Zapier, Make, n8n, and custom HTTPS APIs',
    ],
    fields: [
      {
        key: 'webhookUrl',
        label: 'Public HTTPS Webhook URL',
        placeholder: 'https://hooks.example.com/aigobuild',
        type: 'url',
        required: true,
      },
      {
        key: 'signingSecret',
        label: 'Signing Secret (optional)',
        placeholder: 'whsec_...',
        type: 'password',
        required: false,
      },
    ],
  },
];

export interface VerificationResult {
  ok: boolean;
  error?: string;
  hint: string;
  scopes: string[];
  accountInfo: Record<string, string>;
  normalizedCredentials: Record<string, string>;
}

function getPrimaryHint(creds: Record<string, string>): string {
  const secret =
    creds.token ||
    creds.botToken ||
    creds.apiKey ||
    creds.secretKey ||
    creds.accessToken ||
    creds.clientSecret ||
    creds.signingSecret ||
    creds.webhookUrl ||
    creds.projectUrl ||
    '';
  const clean = secret.trim();
  if (clean.length <= 4) return '••••';
  return `••••${clean.slice(-4)}`;
}

async function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 10000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      ...init,
      redirect: 'error',
      signal: controller.signal,
    });
  } finally {
    clearTimeout(timer);
  }
}

export async function verifyProviderConnection(
  provider: string,
  credentials: Record<string, string>
): Promise<VerificationResult> {
  const clean: Record<string, string> = {};
  for (const [k, v] of Object.entries(credentials)) {
    if (typeof v === 'string') clean[k] = v.trim();
  }

  try {
    switch (provider) {
      case 'groq': {
        if (!clean.apiKey) {
          return { ok: false, error: 'Groq API key is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const res = await fetchWithTimeout('https://api.groq.com/openai/v1/models', {
          headers: { Authorization: `Bearer ${clean.apiKey}` },
        });
        if (!res.ok) {
          return { ok: false, error: `Groq rejected the API key (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { data?: Array<{ id?: string }> };
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['models:read', 'chat:completions'],
          accountInfo: {
            modelsAccessible: String(Array.isArray(data.data) ? data.data.length : 0),
          },
          normalizedCredentials: clean,
        };
      }

      case 'openai': {
        if (!clean.apiKey) {
          return { ok: false, error: 'OpenAI API key is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const res = await fetchWithTimeout('https://api.openai.com/v1/models', {
          headers: { Authorization: `Bearer ${clean.apiKey}` },
        });
        if (!res.ok) {
          return { ok: false, error: `OpenAI rejected the API key (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { data?: Array<{ id?: string }> };
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['models:read'],
          accountInfo: {
            modelsAccessible: String(Array.isArray(data.data) ? data.data.length : 0),
          },
          normalizedCredentials: clean,
        };
      }

      case 'anthropic': {
        if (!clean.apiKey) {
          return { ok: false, error: 'Anthropic API key is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const res = await fetchWithTimeout('https://api.anthropic.com/v1/models', {
          headers: {
            'x-api-key': clean.apiKey,
            'anthropic-version': '2023-06-01',
          },
        });
        if (!res.ok) {
          return { ok: false, error: `Anthropic rejected the API key (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { data?: Array<{ id?: string }> };
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['models:read'],
          accountInfo: {
            modelsAccessible: String(Array.isArray(data.data) ? data.data.length : 0),
          },
          normalizedCredentials: clean,
        };
      }

      case 'github': {
        if (!clean.token) return { ok: false, error: 'GitHub Personal Access Token is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        const res = await fetchWithTimeout('https://api.github.com/user', {
          headers: {
            Authorization: `Bearer ${clean.token}`,
            Accept: 'application/vnd.github+json',
            'User-Agent': 'AigoBuild-Studio',
          },
        });
        if (!res.ok) {
          return { ok: false, error: `GitHub rejected the token (HTTP ${res.status}). Check token validity and expiration.`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { login?: string; name?: string; email?: string; avatar_url?: string };
        const scopeHeader = res.headers.get('x-oauth-scopes') || '';
        const scopes = scopeHeader
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: scopes.length > 0 ? scopes : ['fine-grained'],
          accountInfo: {
            login: data.login || 'authenticated',
            ...(data.name ? { name: data.name } : {}),
            ...(data.email ? { email: data.email } : {}),
            ...(data.avatar_url && data.avatar_url.startsWith('https://') ? { avatarUrl: data.avatar_url } : {}),
          },
          normalizedCredentials: clean,
        };
      }

      case 'gitlab': {
        if (!clean.token) return { ok: false, error: 'GitLab Personal Access Token is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        const res = await fetchWithTimeout('https://gitlab.com/api/v4/user', {
          headers: { 'PRIVATE-TOKEN': clean.token },
        });
        if (!res.ok) {
          return { ok: false, error: `GitLab rejected the token (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { username?: string; name?: string; email?: string; avatar_url?: string };
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['read_user', 'read_api'],
          accountInfo: {
            username: data.username || 'verified',
            ...(data.name ? { name: data.name } : {}),
            ...(data.email ? { email: data.email } : {}),
            ...(data.avatar_url && data.avatar_url.startsWith('https://') ? { avatarUrl: data.avatar_url } : {}),
          },
          normalizedCredentials: clean,
        };
      }

      case 'supabase': {
        const validated = validateSupabaseProjectUrl(clean.projectUrl || '');
        if (!validated) {
          return { ok: false, error: 'Enter a valid HTTPS Supabase Project URL (https://<ref>.supabase.co).', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        if (!clean.apiKey) {
          return { ok: false, error: 'Supabase API key (anon or service_role) is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        clean.projectUrl = validated.url;
        clean.projectRef = validated.projectRef;

        const restRes = await fetchWithTimeout(`${validated.url}/rest/v1/`, {
          headers: {
            apikey: clean.apiKey,
            Authorization: `Bearer ${clean.apiKey}`,
            Accept: 'application/openapi+json',
          },
        });
        if (!restRes.ok) {
          return {
            ok: false,
            error: `Supabase REST API verification failed (HTTP ${restRes.status}). Verify your Project URL and API key.`,
            hint: getPrimaryHint(clean),
            scopes: [],
            accountInfo: {},
            normalizedCredentials: clean,
          };
        }

        const scopes = ['rest:read', 'rest:write', 'schema:inspect'];
        const accountInfo: Record<string, string> = {
          projectRef: validated.projectRef,
          host: validated.url,
          ddlEnabled: 'no',
        };

        if (clean.managementToken) {
          const mgmtRes = await fetchWithTimeout(
            `https://api.supabase.com/v1/projects/${encodeURIComponent(validated.projectRef)}`,
            {
              headers: {
                Authorization: `Bearer ${clean.managementToken}`,
                Accept: 'application/json',
              },
            }
          );
          if (!mgmtRes.ok) {
            return {
              ok: false,
              error: `Supabase Data API succeeded, but Management Token was rejected (HTTP ${mgmtRes.status}). Remove it or check your access token.`,
              hint: getPrimaryHint(clean),
              scopes: [],
              accountInfo: {},
              normalizedCredentials: clean,
            };
          }
          const proj = (await mgmtRes.json()) as { name?: string; region?: string };
          scopes.push('management:ddl');
          accountInfo.ddlEnabled = 'yes';
          if (proj.name) accountInfo.projectName = proj.name;
          if (proj.region) accountInfo.region = proj.region;
        }

        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes,
          accountInfo,
          normalizedCredentials: clean,
        };
      }

      case 'firebase': {
        if (!clean.projectId || !/^[a-z0-9-]+$/i.test(clean.projectId)) {
          return { ok: false, error: 'Enter a valid Firebase Project ID (letters, numbers, hyphens).', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        if (!clean.apiKey) {
          return { ok: false, error: 'Firebase Web API Key is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const res = await fetchWithTimeout(
          `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(clean.apiKey)}`,
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ idToken: 'invalid-check' }),
          }
        );
        const body = (await res.json().catch(() => ({}))) as { error?: { message?: string } };
        const msg = body.error?.message || '';
        // Valid API keys reject the synthetic idToken with INVALID_ID_TOKEN; invalid keys return API_KEY_INVALID
        if (msg.includes('API_KEY_INVALID') || msg.includes('API key not valid') || res.status === 403) {
          return {
            ok: false,
            error: `Firebase rejected the Web API Key (${msg || `HTTP ${res.status}`}).`,
            hint: getPrimaryHint(clean),
            scopes: [],
            accountInfo: {},
            normalizedCredentials: clean,
          };
        }
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['project:identify', 'auth:config:read'],
          accountInfo: {
            projectId: clean.projectId,
          },
          normalizedCredentials: clean,
        };
      }

      case 'vercel': {
        if (!clean.token) return { ok: false, error: 'Vercel Access Token is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        const res = await fetchWithTimeout('https://api.vercel.com/v2/user', {
          headers: { Authorization: `Bearer ${clean.token}` },
        });
        if (!res.ok) {
          return { ok: false, error: `Vercel rejected the access token (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { user?: { username?: string; email?: string; name?: string } };
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['deployments:write', 'deployments:read', 'env:write', 'domains:write'],
          accountInfo: {
            username: data.user?.username || 'verified',
            ...(data.user?.name ? { name: data.user.name } : {}),
            ...(data.user?.email ? { email: data.user.email } : {}),
            ...(clean.teamId ? { teamId: clean.teamId } : {}),
          },
          normalizedCredentials: clean,
        };
      }

      case 'gemini': {
        const keyToTest = clean.apiKey || process.env.GEMINI_API_KEY?.trim() || '';
        if (!keyToTest || keyToTest === 'MY_GEMINI_API_KEY') {
          return {
            ok: false,
            error: 'GEMINI_API_KEY is not configured in server Secrets. Enter a Gemini API key or add GEMINI_API_KEY in Settings > Secrets.',
            hint: '••••',
            scopes: [],
            accountInfo: {},
            normalizedCredentials: clean,
          };
        }
        const ai = new GoogleGenAI({
          apiKey: keyToTest,
          httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
        });
        const check = await ai.interactions.create({
          model: 'gemini-3.5-flash-lite',
          input: 'Reply with OK.',
          store: false,
        });
        if (!check.output_text) {
          return { ok: false, error: 'Gemini did not return a verification response.', hint: getPrimaryHint({ apiKey: keyToTest }), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        return {
          ok: true,
          hint: clean.apiKey ? getPrimaryHint(clean) : 'server-env',
          scopes: ['interactions:create'],
          accountInfo: {
            source: clean.apiKey ? 'Workspace secret' : 'Server environment',
            model: 'gemini-helium',
          },
          normalizedCredentials: clean.apiKey ? clean : { source: 'server-env' },
        };
      }

      case 'gmail':
      case 'gdrive':
      case 'gdocs':
      case 'gsheets':
      case 'gcalendar': {
        return {
          ok: false,
          error:
            provider === 'gcalendar'
              ? 'Google Calendar requires calendar.readonly OAuth scope to be enabled in AI Studio before connecting.'
              : 'Connect this Google Workspace service directly using the Sign in with Google button.',
          hint: '••••',
          scopes: [],
          accountInfo: {},
          normalizedCredentials: clean,
        };
      }

      case 'notion': {
        if (!clean.token) return { ok: false, error: 'Notion integration token is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        const res = await fetchWithTimeout('https://api.notion.com/v1/users/me', {
          headers: {
            Authorization: `Bearer ${clean.token}`,
            'Notion-Version': '2022-06-28',
          },
        });
        if (!res.ok) {
          return { ok: false, error: `Notion rejected the token (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as {
          name?: string;
          avatar_url?: string;
          bot?: { owner?: { user?: { name?: string; person?: { email?: string } } } };
        };
        const ownerEmail = data.bot?.owner?.user?.person?.email;
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['pages:read', 'search:read'],
          accountInfo: {
            name: data.name || 'Notion Integration',
            ...(ownerEmail ? { email: ownerEmail } : {}),
            ...(data.avatar_url && data.avatar_url.startsWith('https://') ? { avatarUrl: data.avatar_url } : {}),
          },
          normalizedCredentials: clean,
        };
      }

      case 'linear': {
        if (!clean.apiKey) return { ok: false, error: 'Linear API key is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        const res = await fetchWithTimeout('https://api.linear.app/graphql', {
          method: 'POST',
          headers: {
            Authorization: clean.apiKey,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ query: '{ viewer { id name email avatarUrl } }' }),
        });
        if (!res.ok) {
          return { ok: false, error: `Linear rejected the API key (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as {
          data?: { viewer?: { name?: string; email?: string; avatarUrl?: string } };
          errors?: Array<{ message?: string }>;
        };
        if (data.errors?.length || !data.data?.viewer) {
          return {
            ok: false,
            error: data.errors?.[0]?.message || 'Linear did not return viewer account details.',
            hint: getPrimaryHint(clean),
            scopes: [],
            accountInfo: {},
            normalizedCredentials: clean,
          };
        }
        const viewer = data.data.viewer;
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['read:viewer', 'read:issues'],
          accountInfo: {
            ...(viewer.name ? { name: viewer.name } : {}),
            ...(viewer.email ? { email: viewer.email } : {}),
            ...(viewer.avatarUrl && viewer.avatarUrl.startsWith('https://') ? { avatarUrl: viewer.avatarUrl } : {}),
          },
          normalizedCredentials: clean,
        };
      }

      case 'trello': {
        if (!clean.apiKey || !clean.token) {
          return { ok: false, error: 'Both Trello API key and token are required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const res = await fetchWithTimeout(
          `https://api.trello.com/1/members/me?key=${encodeURIComponent(clean.apiKey)}&token=${encodeURIComponent(clean.token)}&fields=fullName,username,email,avatarUrl`
        );
        if (!res.ok) {
          return { ok: false, error: `Trello rejected the credentials (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { fullName?: string; username?: string; email?: string; avatarUrl?: string };
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['read:member', 'read:boards'],
          accountInfo: {
            ...(data.fullName ? { name: data.fullName } : {}),
            ...(data.username ? { username: data.username } : {}),
            ...(data.email ? { email: data.email } : {}),
            ...(data.avatarUrl && data.avatarUrl.startsWith('https://') ? { avatarUrl: `${data.avatarUrl}/50.png` } : {}),
          },
          normalizedCredentials: clean,
        };
      }

      case 'stripe': {
        if (!clean.secretKey) return { ok: false, error: 'Stripe secret or restricted key is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        const res = await fetchWithTimeout('https://api.stripe.com/v1/account', {
          headers: { Authorization: `Bearer ${clean.secretKey}` },
        });
        if (!res.ok) {
          return { ok: false, error: `Stripe rejected the key (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { id?: string; email?: string; country?: string };
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['account:read'],
          accountInfo: {
            accountId: data.id || 'verified',
            ...(data.email ? { email: data.email } : {}),
            ...(data.country ? { country: data.country } : {}),
            mode: clean.secretKey.includes('_test_') ? 'test' : 'live',
          },
          normalizedCredentials: clean,
        };
      }

      case 'paypal': {
        if (!clean.clientId || !clean.clientSecret) {
          return { ok: false, error: 'PayPal Client ID and Client Secret are required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const env = (clean.environment || 'sandbox').toLowerCase() === 'live' ? 'live' : 'sandbox';
        clean.environment = env;
        const base = env === 'live' ? 'https://api-m.paypal.com' : 'https://api-m.sandbox.paypal.com';
        const basic = Buffer.from(`${clean.clientId}:${clean.clientSecret}`).toString('base64');
        const res = await fetchWithTimeout(`${base}/v1/oauth2/token`, {
          method: 'POST',
          headers: {
            Authorization: `Basic ${basic}`,
            'Content-Type': 'application/x-www-form-urlencoded',
          },
          body: 'grant_type=client_credentials',
        });
        if (!res.ok) {
          return { ok: false, error: `PayPal rejected the credentials in ${env} mode (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { app_id?: string; scope?: string };
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: data.scope ? data.scope.split(' ').slice(0, 6) : ['oauth2:token:verify'],
          accountInfo: {
            environment: env,
            ...(data.app_id ? { appId: data.app_id } : {}),
          },
          normalizedCredentials: clean,
        };
      }

      case 'figma': {
        if (!clean.accessToken) return { ok: false, error: 'Figma Personal Access Token is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        const res = await fetchWithTimeout('https://api.figma.com/v1/me', {
          headers: { 'X-Figma-Token': clean.accessToken },
        });
        if (!res.ok) {
          return { ok: false, error: `Figma rejected the access token (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { handle?: string; email?: string; img_url?: string };
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['files:read'],
          accountInfo: {
            handle: data.handle || 'verified',
            ...(data.email ? { email: data.email } : {}),
            ...(data.img_url && data.img_url.startsWith('https://') ? { avatarUrl: data.img_url } : {}),
          },
          normalizedCredentials: clean,
        };
      }

      case 'slack': {
        if (!clean.botToken) return { ok: false, error: 'Slack Bot User OAuth Token is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        const res = await fetchWithTimeout('https://slack.com/api/auth.test', {
          method: 'POST',
          headers: { Authorization: `Bearer ${clean.botToken}` },
        });
        if (!res.ok) {
          return { ok: false, error: `Slack API request failed (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { ok?: boolean; error?: string; team?: string; user?: string };
        if (!data.ok) {
          return { ok: false, error: `Slack rejected the token (${data.error || 'invalid_auth'}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['auth:test', 'chat:write'],
          accountInfo: {
            ...(data.team ? { team: data.team } : {}),
            ...(data.user ? { botUser: data.user } : {}),
          },
          normalizedCredentials: clean,
        };
      }

      case 'discord': {
        if (!clean.botToken) return { ok: false, error: 'Discord Bot Token is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        const res = await fetchWithTimeout('https://discord.com/api/v10/users/@me', {
          headers: { Authorization: `Bot ${clean.botToken}` },
        });
        if (!res.ok) {
          return { ok: false, error: `Discord rejected the bot token (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { id?: string; username?: string; global_name?: string; avatar?: string | null };
        const avatarUrl =
          data.id && data.avatar
            ? `https://cdn.discordapp.com/avatars/${encodeURIComponent(data.id)}/${encodeURIComponent(data.avatar)}.png?size=128`
            : undefined;
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['bot:identify'],
          accountInfo: {
            username: data.global_name || data.username || 'verified-bot',
            ...(avatarUrl ? { avatarUrl } : {}),
          },
          normalizedCredentials: clean,
        };
      }

      case 'email': {
        if (!clean.apiKey) return { ok: false, error: 'Resend API key is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        const res = await fetchWithTimeout('https://api.resend.com/domains', {
          headers: { Authorization: `Bearer ${clean.apiKey}` },
        });
        if (!res.ok) {
          return { ok: false, error: `Resend rejected the API key (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { data?: Array<{ name?: string }> };
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['domains:read', 'emails:send'],
          accountInfo: {
            domains: String(data.data?.length ?? 0),
          },
          normalizedCredentials: clean,
        };
      }

      case 'storage': {
        const validated = validateSupabaseProjectUrl(clean.projectUrl || '');
        if (!validated) return { ok: false, error: 'Enter a valid HTTPS Supabase Project URL.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        if (!clean.apiKey) return { ok: false, error: 'API key is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        clean.projectUrl = validated.url;
        const res = await fetchWithTimeout(`${validated.url}/storage/v1/bucket`, {
          headers: {
            apikey: clean.apiKey,
            Authorization: `Bearer ${clean.apiKey}`,
          },
        });
        if (!res.ok) {
          return { ok: false, error: `Storage bucket check failed (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const buckets = (await res.json()) as Array<{ name?: string }>;
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['buckets:read'],
          accountInfo: {
            projectRef: validated.projectRef,
            buckets: String(Array.isArray(buckets) ? buckets.length : 0),
          },
          normalizedCredentials: clean,
        };
      }

      case 'analytics': {
        const host = sanitizePostHogHost(clean.host);
        if (!host) {
          return { ok: false, error: 'Enter a supported PostHog cloud host (https://us.posthog.com or https://eu.posthog.com).', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        if (!clean.apiKey) return { ok: false, error: 'PostHog Personal API Key is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        clean.host = host;
        const res = await fetchWithTimeout(`${host}/api/users/@me/`, {
          headers: { Authorization: `Bearer ${clean.apiKey}` },
        });
        if (!res.ok) {
          return { ok: false, error: `PostHog verification failed (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        const data = (await res.json()) as { email?: string };
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['project:read'],
          accountInfo: {
            host,
            ...(data.email ? { email: data.email } : {}),
          },
          normalizedCredentials: clean,
        };
      }

      case 'auth': {
        if (!clean.secretKey) return { ok: false, error: 'Clerk Secret Key is required.', hint: '••••', scopes: [], accountInfo: {}, normalizedCredentials: clean };
        const res = await fetchWithTimeout('https://api.clerk.com/v1/users?limit=1', {
          headers: { Authorization: `Bearer ${clean.secretKey}` },
        });
        if (!res.ok) {
          return { ok: false, error: `Clerk rejected the secret key (HTTP ${res.status}).`, hint: getPrimaryHint(clean), scopes: [], accountInfo: {}, normalizedCredentials: clean };
        }
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['users:read'],
          accountInfo: {
            mode: clean.secretKey.includes('_test_') ? 'test' : 'live',
          },
          normalizedCredentials: clean,
        };
      }

      case 'automation': {
        const safeUrl = validatePublicHttpsUrl(clean.webhookUrl || '');
        if (!safeUrl) {
          return {
            ok: false,
            error: 'Webhook URL must be a valid public HTTPS URL. Localhost and private IP addresses are not allowed.',
            hint: '••••',
            scopes: [],
            accountInfo: {},
            normalizedCredentials: clean,
          };
        }
        clean.webhookUrl = safeUrl;
        const parsed = new URL(safeUrl);
        return {
          ok: true,
          hint: getPrimaryHint(clean),
          scopes: ['webhook:dispatch'],
          accountInfo: {
            host: parsed.hostname,
            signed: clean.signingSecret ? 'yes' : 'no',
          },
          normalizedCredentials: clean,
        };
      }

      default:
        return {
          ok: false,
          error: `Unsupported integration provider "${provider}".`,
          hint: '••••',
          scopes: [],
          accountInfo: {},
          normalizedCredentials: clean,
        };
    }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err);
    return {
      ok: false,
      error: `Connection attempt failed: ${msg}`,
      hint: getPrimaryHint(clean),
      scopes: [],
      accountInfo: {},
      normalizedCredentials: clean,
    };
  }
}
