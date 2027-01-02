export type ThemeMode = 'dark' | 'light';
export type AiMode = 'plan' | 'build';
export type AiProvider = 'auto' | 'gemini' | 'openai' | 'anthropic';
export type ReasoningLevel = 'low' | 'medium' | 'high';
export type ProjectStatus = 'draft' | 'ready' | 'error';

export interface PromptAttachment {
  id: string;
  name: string;
  mimeType: string;
  size: number;
  kind: 'image' | 'document';
  /** Base64 payload without data URI prefix for images/PDFs, or plain UTF-8 text for text docs */
  data: string;
  previewUrl?: string;
}

export type RoutePath =
  | '/'
  | '/login'
  | '/signup'
  | '/dashboard'
  | '/projects'
  | '/templates'
  | '/database'
  | '/integrations'
  | '/deployments'
  | '/analytics'
  | '/team'
  | '/pricing'
  | '/billing'
  | '/docs'
  | '/workspace'
  | '/editor'
  | '/conversations'
  | '/design-systems'
  | '/tasks'
  | '/checkpoints'
  | '/testing'
  | '/security'
  | '/doctor'
  | '/importer'
  | '/mobile'
  | '/automations'
  | '/api-builder'
  | '/performance'
  | '/settings'
  | '/account'
  | '/owner';

export type ProjectType =
  | 'web'
  | 'saas'
  | 'dashboard'
  | 'commerce'
  | 'marketplace'
  | 'ai'
  | 'tool'
  | 'portfolio';

export interface UserPreferences {
  theme: ThemeMode;
  defaultMode: AiMode;
  defaultReasoning: ReasoningLevel;
  autoPreview: boolean;
}

export interface UserProfile extends UserPreferences {
  uid: string;
  displayName: string;
  email: string;
  createdAt: number;
  updatedAt: number;
}

export interface ProjectFile {
  id: string;
  path: string;
  language: string;
  content: string;
  updatedAt: number;
}

export interface ScreenshotAttachment {
  id: string;
  label: string;
  viewport: 'desktop' | 'tablet' | 'mobile';
  width: number;
  height: number;
  mimeType: string;
  sizeBytes: number;
  /** Signed URL (Supabase) or captured data URL (local-browser) */
  dataUrl: string;
  storageBackend?: 'supabase' | 'local-browser';
  storagePath?: string;
  annotated?: boolean;
  createdAt: number;
}

export interface ProjectMessage {
  id: string;
  role: 'user' | 'assistant';
  mode: AiMode;
  content: string;
  filePaths: string[];
  screenshots?: ScreenshotAttachment[];
  webSources?: Array<{ title: string; url: string; snippet: string; domain: string }>;
  errorMessage?: string;
  createdAt: number;
}

export interface Project {
  id: string;
  ownerId: string;
  name: string;
  description: string;
  templateId?: string;
  iconUrl?: string;
  latestScreenshotUrl?: string;
  projectType?: ProjectType;
  mode: AiMode;
  entryFile: string;
  fileCount: number;
  status: ProjectStatus;
  pinned?: boolean;
  archived?: boolean;
  createdAt: number;
  updatedAt: number;
}

export interface TemplateFile {
  path: string;
  content: string;
}

export type TemplateCategory =
  | 'All'
  | 'Business Websites'
  | 'SaaS'
  | 'Dashboards'
  | 'Commerce'
  | 'Marketing'
  | 'Blogs'
  | 'Admin Panels'
  | 'Telegram Mini Apps'
  | 'Social Platforms'
  | 'Developer Tools'
  | 'Portfolios';

export interface TemplateItem {
  id: string;
  name: string;
  category: Exclude<TemplateCategory, 'All'>;
  stack: string;
  description: string;
  promptHint: string;
  imageUrl?: string;
  schematic: 'grid' | 'split' | 'columns' | 'editorial' | 'console' | 'catalog';
  files: TemplateFile[];
  published?: boolean;
  createdBy?: string;
  createdAt?: number;
  updatedAt?: number;
}

export interface BuildCheckIssue {
  file: string;
  severity: 'error' | 'warning';
  message: string;
}

export type WorkspaceRole = 'owner' | 'admin' | 'editor' | 'viewer';

export interface WorkspaceSummary {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  role: WorkspaceRole;
  memberCount?: number;
  createdAt: number;
  updatedAt: number;
}

export interface WorkspaceMember {
  workspaceId: string;
  uid: string;
  email: string;
  displayName: string;
  role: WorkspaceRole;
  joinedAt: number;
}

export interface WorkspaceInvitation {
  id: string;
  workspaceId: string;
  email: string;
  role: Exclude<WorkspaceRole, 'owner'>;
  invitedBy: string;
  invitedByEmail: string;
  status: 'pending' | 'accepted' | 'revoked';
  createdAt: number;
}

export interface ProjectAccessRule {
  workspaceId: string;
  projectId: string;
  projectName: string;
  minRole: WorkspaceRole;
  updatedAt: number;
}

export interface CollaborationEvent {
  id: string;
  workspaceId: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  target: string;
  createdAt: number;
}

export interface ConnectorCatalogField {
  key: string;
  label: string;
  placeholder: string;
  type: 'text' | 'password' | 'url';
  required: boolean;
  helper?: string;
}

export type ConnectorScopeType = 'workspace' | 'project' | 'end_user';

export interface ConnectorCatalogItem {
  id: string;
  name: string;
  category: string;
  description: string;
  setupInstructions: string[];
  scopes: string[];
  fields: ConnectorCatalogField[];
  docsUrl: string;
  authMethod?: 'API Key' | 'OAuth 2.0' | 'Access Token' | 'Webhook';
  requiresOAuthSetup?: boolean;
  supportsMultipleAccounts?: boolean;
  aiCapabilities?: string[];
  highlights?: string[];
}

export interface PublicConnector {
  id: string;
  workspaceId: string;
  provider: string;
  label: string;
  accountLabel?: string;
  status: 'connected' | 'error' | 'expired' | 'disconnected';
  scopeType: ConnectorScopeType;
  projectIds: string[];
  scopes: string[];
  hint: string;
  accountInfo: Record<string, string>;
  useInAiBuilder: boolean;
  lastVerifiedAt: number | null;
  lastError: string | null;
  expiresAt: number | null;
  updatedAt: number;
}

export type CustomConnectorKind = 'rest' | 'mcp';
export type CustomConnectorAuthMethod = 'none' | 'bearer' | 'api_key' | 'basic';

export interface PublicCustomConnector {
  id: string;
  workspaceId: string;
  name: string;
  kind: CustomConnectorKind;
  endpoint: string;
  authMethod: CustomConnectorAuthMethod;
  headerName?: string;
  hint: string;
  tools: string[];
  scopes: string[];
  enabled: boolean;
  projectIds: string[];
  status: 'connected' | 'error' | 'expired' | 'disconnected';
  lastVerifiedAt: number | null;
  lastError: string | null;
  updatedAt: number;
}
