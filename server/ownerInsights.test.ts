import assert from 'node:assert/strict';
import test from 'node:test';
import {
  buildRecommendations,
  computePlatformReadiness,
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

test('buildRecommendations prioritizes critical items before warning and info', () => {
  const recs = buildRecommendations(
    baseInput({
      persistentEncryption: false,
      geminiConfigured: false,
      stripeConnected: false,
      platformSettings: { ...defaultPlatformSettings(), maintenanceMode: true },
    })
  );

  assert.equal(recs[0].id, 'set-encryption-key');
  assert.equal(recs[0].priority, 'critical');
  assert.ok(recs.some((r) => r.id === 'maintenance-active' && r.priority === 'warning'));
  assert.ok(recs.some((r) => r.id === 'connect-stripe' && r.priority === 'info'));
});
