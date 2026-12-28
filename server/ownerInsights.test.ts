import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRecommendations,
  computeAiReliabilityMetrics,
  computePlatformReadiness,
  computeQuotaSummary,
  computeUserHealthScores,
  detectAnomalies,
  escapeCsvCell,
  toCsv,
  type OwnerInsightsInput,
} from './ownerInsights.ts';
import { defaultPlatformSettings } from './store.ts';

function baseInput(overrides: Partial<OwnerInsightsInput> = {}): OwnerInsightsInput {
  return {
    nowMs: Date.UTC(2026, 11, 26, 12, 0, 0),
    usageEvents: [],
    deployments: [],
    connectors: [],
    customConnectors: [],
    securityEvents: [],
    knownUsers: [],
    userControls: [],
    platformSettings: defaultPlatformSettings(),
    persistentEncryption: true,
    geminiConfigured: true,
    openaiConfigured: false,
    anthropicConfigured: false,
    supabaseAdminConnected: false,
    stripeConnected: false,
    firestoreRulesReady: true,
    supabaseMigrationReady: true,
    ...overrides,
  };
}

test('escapeCsvCell neutralizes spreadsheet formula injection and escapes quotes', () => {
  assert.equal(escapeCsvCell('=SUM(A1:A2)'), `"'=SUM(A1:A2)"`);
  assert.equal(escapeCsvCell('+cmd|calc'), `"'+cmd|calc"`);
  assert.equal(escapeCsvCell('-1+1'), `"'-1+1"`);
  assert.equal(escapeCsvCell('@IMPORTDATA("http://x")'), `"'@IMPORTDATA(""http://x"")"`);
  assert.equal(escapeCsvCell('\tfoo'), `"'\tfoo"`);
  assert.equal(escapeCsvCell('hello, "world"'), `"hello, ""world"""`);
  assert.equal(escapeCsvCell(null), `""`);
});

test('toCsv generates CRLF RFC 4180 CSV with safe header and data rows', () => {
  const csv = toCsv(['Name', 'Note'], [['Alice', '=1+1'], ['Bob', 'ok']]);
  assert.equal(csv, `"Name","Note"\r\n"Alice","'=1+1"\r\n"Bob","ok"`);
});

test('computePlatformReadiness scores healthy vs incomplete configurations accurately', () => {
  const healthy = computePlatformReadiness(baseInput());
  assert.equal(healthy.score, 100);
  assert.equal(healthy.grade, 'strong');

  const degraded = computePlatformReadiness(
    baseInput({
      persistentEncryption: false,
      geminiConfigured: false,
      firestoreRulesReady: false,
    })
  );
  assert.equal(degraded.score, 50);
  assert.equal(degraded.grade, 'attention');
});

test('detectAnomalies returns empty when baseline is clean and detects spikes', () => {
  const now = Date.UTC(2026, 11, 26, 12, 0, 0);
  assert.equal(detectAnomalies(baseInput({ nowMs: now })).length, 0);

  const alerts = detectAnomalies(
    baseInput({
      nowMs: now,
      usageEvents: [
        { id: '1', ownerUid: 'u1', workspaceId: 'w1', projectId: 'p1', projectName: 'App', kind: 'ai_request', inputTokens: 100, outputTokens: 50, status: 'error', durationMs: 200, createdAt: now - 1000 },
        { id: '2', ownerUid: 'u1', workspaceId: 'w1', projectId: 'p1', projectName: 'App', kind: 'ai_request', inputTokens: 100, outputTokens: 50, status: 'error', durationMs: 200, createdAt: now - 2000 },
        { id: '3', ownerUid: 'u1', workspaceId: 'w1', projectId: 'p1', projectName: 'App', kind: 'build', inputTokens: 100, outputTokens: 50, status: 'success', durationMs: 200, createdAt: now - 3000 },
        { id: '4', ownerUid: 'u1', workspaceId: 'w1', projectId: 'p1', projectName: 'App', kind: 'build', inputTokens: 100, outputTokens: 50, status: 'success', durationMs: 200, createdAt: now - 4000 },
        { id: '5', ownerUid: 'u1', workspaceId: 'w1', projectId: 'p1', projectName: 'App', kind: 'build', inputTokens: 100, outputTokens: 50, status: 'success', durationMs: 200, createdAt: now - 5000 },
      ],
      securityEvents: [
        { id: 's1', type: 'unverified_owner_attempt', severity: 'critical', actorUid: 'u9', actorEmail: 'x@example.com', message: 'Blocked', route: '/api/owner/session', createdAt: now - 500 },
      ],
    })
  );

  const ids = alerts.map((a) => a.id);
  assert.ok(ids.includes('ai-error-spike'));
  assert.ok(ids.includes('ai-usage-concentration'));
  assert.ok(ids.includes('owner-access-attempts'));
  assert.equal(alerts[0].severity, 'critical');
});

test('computeAiReliabilityMetrics computes percentiles, ratios, and clustered top errors', () => {
  const now = Date.UTC(2026, 11, 26, 12, 0, 0);
  const empty = computeAiReliabilityMetrics([], now);
  assert.equal(empty.totalRequests, 0);
  assert.equal(empty.successRatePct, null);
  assert.equal(empty.p95LatencyMs, null);

  const metrics = computeAiReliabilityMetrics(
    [
      { id: '1', ownerUid: 'u1', workspaceId: 'w1', projectId: 'p1', projectName: 'A', kind: 'ai_request', inputTokens: 200, outputTokens: 100, status: 'success', durationMs: 100, createdAt: now - 1000 },
      { id: '2', ownerUid: 'u1', workspaceId: 'w1', projectId: 'p1', projectName: 'A', kind: 'ai_request', inputTokens: 200, outputTokens: 100, status: 'success', durationMs: 200, createdAt: now - 2000 },
      { id: '3', ownerUid: 'u1', workspaceId: 'w1', projectId: 'p1', projectName: 'A', kind: 'build', inputTokens: 200, outputTokens: 100, status: 'success', durationMs: 300, createdAt: now - 3000 },
      { id: '4', ownerUid: 'u1', workspaceId: 'w1', projectId: 'p1', projectName: 'A', kind: 'build', inputTokens: 200, outputTokens: 100, status: 'error', durationMs: 900, errorMessage: 'Rate limit exceeded', createdAt: now - 4000 },
      { id: '5', ownerUid: 'u1', workspaceId: 'w1', projectId: 'p1', projectName: 'A', kind: 'ai_request', inputTokens: 200, outputTokens: 100, status: 'error', durationMs: 1000, errorMessage: 'Rate   limit exceeded', createdAt: now - 5000 },
    ],
    now
  );

  assert.equal(metrics.totalRequests, 5);
  assert.equal(metrics.successRatePct, 60);
  assert.equal(metrics.p50LatencyMs, 300);
  assert.equal(metrics.p95LatencyMs, 1000);
  assert.equal(metrics.maxLatencyMs, 1000);
  assert.equal(metrics.avgTokensPerReq, 300);
  assert.equal(metrics.inputOutputRatio, 2);
  assert.equal(metrics.topErrors.length, 1);
  assert.equal(metrics.topErrors[0].count, 2);
  assert.equal(metrics.topErrors[0].pct, 100);
});

test('computeQuotaSummary and computeUserHealthScores flag pressure and risk accurately', () => {
  const now = Date.UTC(2026, 11, 26, 12, 0, 0);
  const input = baseInput({
    nowMs: now,
    knownUsers: [
      { uid: 'u1', email: 'healthy@example.com', displayName: 'Healthy', emailVerified: true, firstSeenAt: now - 5000, lastSeenAt: now - 1000 },
      { uid: 'u2', email: 'near@example.com', displayName: 'Near', emailVerified: false, firstSeenAt: now - 5000, lastSeenAt: now - 1000 },
      { uid: 'u3', email: 'atlimit@example.com', displayName: 'AtLimit', emailVerified: true, firstSeenAt: now - 5000, lastSeenAt: now - 1000 },
    ],
    userControls: [
      { uid: 'u2', email: 'near@example.com', status: 'active', reason: '', riskFlag: 'watch', dailyAiLimit: 5, updatedBy: 'owner', updatedAt: now },
      { uid: 'u3', email: 'atlimit@example.com', status: 'suspended', reason: 'Abuse', riskFlag: 'restricted', dailyAiLimit: 2, updatedBy: 'owner', updatedAt: now },
    ],
    usageEvents: [
      { id: '1', ownerUid: 'u2', workspaceId: 'w1', projectId: 'p1', projectName: 'A', kind: 'ai_request', inputTokens: 10, outputTokens: 10, status: 'success', durationMs: 100, createdAt: now - 1000 },
      { id: '2', ownerUid: 'u2', workspaceId: 'w1', projectId: 'p1', projectName: 'A', kind: 'ai_request', inputTokens: 10, outputTokens: 10, status: 'success', durationMs: 100, createdAt: now - 2000 },
      { id: '3', ownerUid: 'u2', workspaceId: 'w1', projectId: 'p1', projectName: 'A', kind: 'ai_request', inputTokens: 10, outputTokens: 10, status: 'success', durationMs: 100, createdAt: now - 3000 },
      { id: '4', ownerUid: 'u2', workspaceId: 'w1', projectId: 'p1', projectName: 'A', kind: 'ai_request', inputTokens: 10, outputTokens: 10, status: 'success', durationMs: 100, createdAt: now - 4000 },
      { id: '5', ownerUid: 'u3', workspaceId: 'w1', projectId: 'p1', projectName: 'A', kind: 'build', inputTokens: 10, outputTokens: 10, status: 'error', durationMs: 100, createdAt: now - 1000 },
      { id: '6', ownerUid: 'u3', workspaceId: 'w1', projectId: 'p1', projectName: 'A', kind: 'build', inputTokens: 10, outputTokens: 10, status: 'error', durationMs: 100, createdAt: now - 2000 },
    ],
  });

  const quota = computeQuotaSummary(input);
  assert.equal(quota.limitedUsers, 2);
  assert.equal(quota.nearLimitUsers, 1);
  assert.equal(quota.atLimitUsers, 1);
  assert.equal(quota.totalDailyRequests, 6);

  const health = computeUserHealthScores(input);
  assert.equal(health.rows[0].uid, 'u3');
  assert.equal(health.rows[0].band, 'at_risk');
  assert.equal(health.summary.healthy, 1);
  assert.equal(health.summary.watch, 1);
  assert.equal(health.summary.atRisk, 1);
});

test('buildRecommendations prioritizes critical items and surfaces new real-data advisories', () => {
  const now = Date.UTC(2026, 11, 26, 12, 0, 0);
  const recs = buildRecommendations(
    baseInput({
      nowMs: now,
      persistentEncryption: false,
      geminiConfigured: false,
      stripeConnected: false,
      storeBytes: 6 * 1024 * 1024,
      auditLogCount: 150,
      workspaces: [{ id: 'w1', name: 'Empty Sandbox', usageCount: 0, deploymentCount: 0 }],
      platformSettings: {
        ...defaultPlatformSettings(),
        maintenanceMode: true,
        features: { ...defaultPlatformSettings().features, aiBuild: false },
      },
    })
  );

  assert.equal(recs[0].id, 'set-encryption-key');
  assert.equal(recs[0].priority, 'critical');
  assert.equal(recs[0].dismissible, false);
  assert.equal(recs[0].category, 'security');

  const ids = recs.map((r) => r.id);
  assert.ok(ids.includes('maintenance-active'));
  assert.ok(ids.includes('ai-build-disabled'));
  assert.ok(ids.includes('store-size-growth'));
  assert.ok(ids.includes('inactive-workspaces'));
  assert.ok(ids.includes('audit-log-archive'));
  assert.ok(ids.includes('connect-stripe'));
  assert.ok(recs.find((r) => r.id === 'connect-stripe')?.dismissible === true);
});

