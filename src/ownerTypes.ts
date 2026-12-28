export type OwnerSection =
  | 'overview'
  | 'recommendations'
  | 'users'
  | 'workspaces'
  | 'projects'
  | 'templates'
  | 'ai-usage'
  | 'deployments'
  | 'integrations'
  | 'billing'
  | 'security'
  | 'audit-logs'
  | 'health'
  | 'settings';

export type OwnerDateRange = '7d' | '30d' | '90d' | 'all';

export interface DailySeriesPoint {
  date: string;
  label: string;
  count: number;
  secondaryCount?: number;
}

export interface OwnerSessionResponse {
  authorized: boolean;
  owner?: {
    uid: string;
    email: string;
    name: string;
    emailVerified: boolean;
  };
  dataSources?: {
    authProvider: string;
    primaryDatabase: string;
    supabaseAdminConnected: boolean;
    stripeConnected: boolean;
  };
  error?: string;
}

export type OwnerUserRiskFlag = 'normal' | 'trusted' | 'watch' | 'restricted';

export interface OwnerUserRow {
  uid: string;
  email: string;
  displayName: string;
  emailVerified: boolean;
  isPlatformOwner: boolean;
  status: 'active' | 'suspended' | 'deleted';
  statusReason: string;
  riskFlag: OwnerUserRiskFlag;
  dailyAiLimit: number | null;
  dailyAiRequestsUsed: number;
  ownerNotes: string;
  workspaceCount: number;
  workspaceIds: string[];
  aiRequests: number;
  totalTokens: number;
  createdAt: number;
  lastActivityAt: number;
  source: string;
  healthScore?: number;
  healthBand?: 'healthy' | 'watch' | 'at_risk';
  healthReasons?: string[];
}

export interface OwnerAnnouncement {
  enabled: boolean;
  severity: 'info' | 'warning' | 'critical';
  message: string;
  target: 'all' | 'owners_only';
  updatedBy: string | null;
  updatedAt: number;
}

export interface OwnerReadinessCheck {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'info';
  detail: string;
  section: OwnerSection;
  weight: number;
}

export interface OwnerReadinessReport {
  score: number;
  grade: 'strong' | 'good' | 'attention';
  checks: OwnerReadinessCheck[];
}

export interface OwnerAnomalyAlert {
  id: string;
  severity: 'critical' | 'warning';
  title: string;
  detail: string;
  metric: string;
  section: OwnerSection;
}

export type OwnerRecommendationCategory =
  | 'security'
  | 'reliability'
  | 'cost'
  | 'configuration'
  | 'growth';

export type OwnerRecommendationImpact = 'high' | 'medium' | 'low';

export interface OwnerRecommendation {
  id: string;
  priority: 'critical' | 'warning' | 'info';
  category?: OwnerRecommendationCategory;
  impact?: OwnerRecommendationImpact;
  dismissible?: boolean;
  title: string;
  description: string;
  actionLabel: string;
  section: OwnerSection;
}

export interface OwnerAiErrorSignature {
  message: string;
  count: number;
  pct: number;
}

export interface OwnerAiReliabilityMetrics {
  totalRequests: number;
  successRatePct: number | null;
  p50LatencyMs: number | null;
  p95LatencyMs: number | null;
  maxLatencyMs: number | null;
  avgTokensPerReq: number | null;
  inputOutputRatio: number | null;
  topErrors: OwnerAiErrorSignature[];
}

export interface OwnerQuotaSummary {
  limitedUsers: number;
  nearLimitUsers: number;
  atLimitUsers: number;
  totalDailyRequests: number;
}

export interface OwnerUserHealthRow {
  uid: string;
  email: string;
  displayName: string;
  score: number;
  band: 'healthy' | 'watch' | 'at_risk';
  reasons: string[];
  quotaPct: number | null;
  aiRequests24h: number;
  errorRatePct: number | null;
  lastActivityAt: number;
}

export interface OwnerUserHealthSummary {
  healthy: number;
  watch: number;
  atRisk: number;
  averageScore: number | null;
}

export interface OwnerAdvisorResponse {
  generatedAt: number;
  readiness: OwnerReadinessReport;
  anomalies: OwnerAnomalyAlert[];
  recommendations: OwnerRecommendation[];
  aiReliability: OwnerAiReliabilityMetrics;
  quotaSummary: OwnerQuotaSummary;
  userHealth: OwnerUserHealthRow[];
  userHealthSummary: OwnerUserHealthSummary;
}

export interface OwnerWorkspaceRow {
  id: string;
  name: string;
  description: string;
  ownerId: string;
  ownerEmail: string;
  ownerName: string;
  createdAt: number;
  updatedAt: number;
  members: Array<{
    workspaceId: string;
    uid: string;
    email: string;
    displayName: string;
    role: string;
    joinedAt: number;
  }>;
  invitations: Array<{
    id: string;
    email: string;
    role: string;
    invitedByEmail: string;
    status: string;
    createdAt: number;
  }>;
  recentActivity: Array<{
    id: string;
    actorEmail: string;
    action: string;
    target: string;
    createdAt: number;
  }>;
  connectorCount: number;
  deploymentCount: number;
  usageCount: number;
}

export interface OwnerOverviewResponse {
  range: OwnerDateRange;
  generatedAt: number;
  metrics: {
    totalUsers: number;
    newUsers: number;
    activeUsers: number;
    suspendedUsers: number;
    totalWorkspaces: number;
    aiRequests: number;
    aiSuccessRequests: number;
    aiFailedRequests: number;
    totalDeployments: number;
    failedDeployments: number;
    platformErrors: number;
    storeBytes: number | null;
    connectedIntegrations: number;
    customConnectors: number;
  };
  charts: {
    userGrowth: DailySeriesPoint[];
    aiUsage: DailySeriesPoint[];
    deployments: DailySeriesPoint[];
  };
  insights?: {
    readiness: OwnerReadinessReport;
    anomalies: OwnerAnomalyAlert[];
    recommendations: OwnerRecommendation[];
    aiReliability?: OwnerAiReliabilityMetrics;
    quotaSummary?: OwnerQuotaSummary;
    userHealthSummary?: OwnerUserHealthSummary;
  };
  announcement?: OwnerAnnouncement;
  recentActivity: Array<{
    id: string;
    workspaceId: string;
    actorEmail: string;
    action: string;
    target: string;
    createdAt: number;
  }>;
  recentRegistrations: OwnerUserRow[];
  recentDeployments: Array<{
    id: string;
    workspaceId: string;
    projectName: string;
    provider: string;
    status: string;
    url: string | null;
    createdAt: number;
  }>;
  health: {
    server: string;
    aiGateway: string;
    encryption: string;
    supabaseAdmin: string;
    stripeBilling: string;
    maintenanceMode: boolean;
  };
  dataSources: {
    authProvider: string;
    primaryDatabase: string;
    supabaseAdminConnected: boolean;
    stripeConnected: boolean;
  };
}

export interface OwnerAiUsageResponse {
  range: OwnerDateRange;
  totalRequests: number;
  successRequests: number;
  failedRequests: number;
  buildRequests: number;
  planRequests: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  byModel: Array<{
    model: string;
    requests: number;
    errors: number;
    inputTokens: number;
    outputTokens: number;
  }>;
  byUser: Array<{
    ownerUid: string;
    label: string;
    requests: number;
    errors: number;
    totalTokens: number;
  }>;
  byWorkspace: Array<{
    workspaceId: string;
    label: string;
    requests: number;
    errors: number;
    totalTokens: number;
  }>;
  daily: DailySeriesPoint[];
  errors: Array<{
    id: string;
    projectName: string;
    model: string;
    mode: string;
    errorMessage: string;
    ownerUid: string;
    workspaceId: string;
    createdAt: number;
  }>;
  costStatus: string;
  costNote: string;
  reliability?: OwnerAiReliabilityMetrics;
}

export interface OwnerDeploymentRow {
  id: string;
  workspaceId: string;
  workspaceName: string;
  projectId: string;
  projectName: string;
  provider: string;
  providerDeploymentId: string;
  url: string | null;
  status: string;
  errorMessage?: string;
  createdBy: string;
  createdAt: number;
  updatedAt: number;
}

export interface OwnerConnectorRow {
  id: string;
  workspaceId: string;
  workspaceName: string;
  provider: string;
  label: string;
  status: string;
  hint: string;
  accountInfo: Record<string, string>;
  scopes: string[];
  lastVerifiedAt: number | null;
  lastError: string | null;
  updatedAt: number;
}

export interface OwnerCustomConnectorRow {
  id: string;
  workspaceId: string;
  workspaceName: string;
  name: string;
  kind: string;
  endpoint: string;
  authMethod: string;
  enabled: boolean;
  status: string;
  tools: string[];
  lastVerifiedAt: number | null;
  lastError: string | null;
  updatedAt: number;
}

export interface OwnerBillingResponse {
  connected: boolean;
  provider: string | null;
  message?: string;
  error?: string;
  metrics: {
    activeSubscriptions: number;
    totalSubscriptions: number;
    failedPayments: number;
    refundCount: number;
    availableBalance: Array<{ amount: number; currency: string }>;
    pendingBalance: Array<{ amount: number; currency: string }>;
  } | null;
  subscriptions: Array<{
    id: string;
    status: string;
    customer: string;
    plan: string;
    amount: number;
    currency: string;
    currentPeriodEnd: number;
  }>;
  charges: Array<{
    id: string;
    amount: number;
    currency: string;
    status: string;
    paid: boolean;
    email: string | null;
    createdAt: number;
  }>;
  refunds: Array<{
    id: string;
    amount: number;
    currency: string;
    status: string;
    createdAt: number;
  }>;
}

export interface OwnerSecurityEvent {
  id: string;
  type: string;
  severity: 'info' | 'warning' | 'critical';
  actorUid: string;
  actorEmail: string;
  message: string;
  route: string;
  createdAt: number;
}

export interface OwnerAuditLogRow {
  id: string;
  actorUid: string;
  actorEmail: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details: string;
  outcome: 'success' | 'denied' | 'error';
  createdAt: number;
}

export interface OwnerHealthResponse {
  status: string;
  checkedAt: number;
  runtime: {
    nodeVersion: string;
    platform: string;
    uptimeSeconds: number;
    rssBytes: number;
    heapUsedBytes: number;
    heapTotalBytes: number;
    storeBytes: number | null;
  };
  services: Array<{
    id: string;
    name: string;
    status: string;
    detail: string;
  }>;
  aiProviders: Array<{
    id: string;
    name: string;
    configured: boolean;
  }>;
  recentErrorCount: number;
}

export interface OwnerPlatformSettings {
  maintenanceMode: boolean;
  maintenanceMessage: string;
  allowNewSignups: boolean;
  announcement: OwnerAnnouncement;
  features: {
    aiBuild: boolean;
    mcpTools: boolean;
    githubSync: boolean;
    vercelDeploy: boolean;
    customConnectors: boolean;
    templateGallery: boolean;
  };
  updatedBy: string | null;
  updatedAt: number;
}

export interface OwnerSettingsResponse {
  ownerAllowlist: string[];
  settings: OwnerPlatformSettings;
  configSummary: {
    authProvider: string;
    primaryDatabase: string;
    supabaseAdminConfigured: boolean;
    stripeConfigured: boolean;
    persistentEncryption: boolean;
    geminiConfigured: boolean;
    openaiConfigured: boolean;
    anthropicConfigured: boolean;
  };
}
