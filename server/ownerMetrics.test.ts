import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildDailySeries,
  countDeploymentOutcomes,
  filterByDateRange,
  summarizeAiUsage,
} from './ownerMetrics.ts';
import type { RecordedDeployment, UsageEvent } from './store.ts';

const NOW = Date.UTC(2026, 11, 26, 12, 0, 0);
const DAY = 24 * 60 * 60 * 1000;

test('filterByDateRange filters events accurately across 7d, 30d, and all', () => {
  const rows = [
    { createdAt: NOW - 2 * DAY },
    { createdAt: NOW - 10 * DAY },
    { createdAt: NOW - 40 * DAY },
  ];
  assert.equal(filterByDateRange(rows, '7d', NOW).length, 1);
  assert.equal(filterByDateRange(rows, '30d', NOW).length, 2);
  assert.equal(filterByDateRange(rows, 'all', NOW).length, 3);
});

test('buildDailySeries creates continuous UTC day buckets with accurate counts', () => {
  const series = buildDailySeries([NOW, NOW, NOW - 2 * DAY], '7d', NOW);
  assert.equal(series.length, 7);
  assert.equal(series[6].count, 2);
  assert.equal(series[4].count, 1);
  assert.equal(series[5].count, 0);
});

test('summarizeAiUsage aggregates real requests, tokens, models, users, and errors', () => {
  const events: UsageEvent[] = [
    {
      id: '1',
      ownerUid: 'u1',
      workspaceId: 'w1',
      projectId: 'p1',
      projectName: 'Alpha',
      kind: 'build',
      mode: 'build',
      model: 'gemini-helium',
      inputTokens: 1200,
      outputTokens: 800,
      status: 'success',
      durationMs: 1400,
      createdAt: NOW - DAY,
    },
    {
      id: '2',
      ownerUid: 'u2',
      workspaceId: 'w1',
      projectId: 'p2',
      projectName: 'Beta',
      kind: 'ai_request',
      mode: 'plan',
      model: 'gpt-4o-mini',
      inputTokens: 300,
      outputTokens: 0,
      status: 'error',
      errorMessage: 'API quota reached',
      durationMs: 500,
      createdAt: NOW - 2 * DAY,
    },
  ];
  const summary = summarizeAiUsage(events, '7d', NOW);
  assert.equal(summary.totalRequests, 2);
  assert.equal(summary.successRequests, 1);
  assert.equal(summary.failedRequests, 1);
  assert.equal(summary.buildRequests, 1);
  assert.equal(summary.planRequests, 1);
  assert.equal(summary.inputTokens, 1500);
  assert.equal(summary.outputTokens, 800);
  assert.equal(summary.totalTokens, 2300);
  assert.equal(summary.byModel.length, 2);
  assert.equal(summary.errors.length, 1);
  assert.equal(summary.errors[0].errorMessage, 'API quota reached');
});

test('countDeploymentOutcomes classifies ready, failed, and in-progress states', () => {
  const deps: RecordedDeployment[] = [
    {
      id: 'd1',
      workspaceId: 'w1',
      projectId: 'p1',
      projectName: 'A',
      provider: 'vercel',
      providerDeploymentId: 'v1',
      url: 'https://a.vercel.app',
      status: 'READY',
      createdBy: 'u1',
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'd2',
      workspaceId: 'w1',
      projectId: 'p2',
      projectName: 'B',
      provider: 'github',
      providerDeploymentId: 'g1',
      url: null,
      status: 'failed',
      createdBy: 'u1',
      createdAt: NOW,
      updatedAt: NOW,
    },
    {
      id: 'd3',
      workspaceId: 'w1',
      projectId: 'p3',
      projectName: 'C',
      provider: 'vercel',
      providerDeploymentId: 'v2',
      url: null,
      status: 'BUILDING',
      createdBy: 'u1',
      createdAt: NOW,
      updatedAt: NOW,
    },
  ];
  const counts = countDeploymentOutcomes(deps);
  assert.deepEqual(counts, { total: 3, failed: 1, succeeded: 1, inProgress: 1 });
});
