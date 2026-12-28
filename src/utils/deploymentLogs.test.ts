import test from 'node:test';
import assert from 'node:assert/strict';
import {
  classifyLogLevel,
  countLogsByLevel,
  filterDeploymentLogs,
  formatLogsAsText,
  getEligibleRollbackIds,
} from './deploymentLogs';

const SAMPLE_LOGS = [
  { timestamp: 1700000000000, type: 'command', text: '$ npm run build' },
  { timestamp: 1700000001000, type: 'stdout', text: 'Compiling modules...' },
  { timestamp: 1700000002000, type: 'stdout', text: 'Warning: bundle size exceeds 500kb' },
  { timestamp: 1700000003000, type: 'stderr', text: 'TypeError: Cannot read properties of undefined' },
];

test('classifyLogLevel and countLogsByLevel categorize lines accurately', () => {
  assert.equal(classifyLogLevel(SAMPLE_LOGS[0]), 'command');
  assert.equal(classifyLogLevel(SAMPLE_LOGS[1]), 'info');
  assert.equal(classifyLogLevel(SAMPLE_LOGS[2]), 'warn');
  assert.equal(classifyLogLevel(SAMPLE_LOGS[3]), 'error');

  const counts = countLogsByLevel(SAMPLE_LOGS);
  assert.deepEqual(counts, {
    all: 4,
    error: 1,
    warn: 1,
    command: 1,
    info: 1,
  });
});

test('filterDeploymentLogs filters by level and search text', () => {
  const onlyErrors = filterDeploymentLogs(SAMPLE_LOGS, { level: 'error' });
  assert.equal(onlyErrors.length, 1);
  assert.match(onlyErrors[0].text, /TypeError/);

  const searchBundle = filterDeploymentLogs(SAMPLE_LOGS, { query: 'bundle', level: 'all' });
  assert.equal(searchBundle.length, 1);
  assert.match(searchBundle[0].text, /500kb/);

  const formatted = formatLogsAsText(onlyErrors);
  assert.match(formatted, /\[ERROR\] TypeError/);
});

test('getEligibleRollbackIds selects only prior READY production deployments', () => {
  const eligible = getEligibleRollbackIds([
    { uid: 'd4', state: 'READY', target: 'production', createdAt: 400 },
    { uid: 'd3', state: 'ERROR', target: 'production', createdAt: 350 },
    { uid: 'd2', state: 'READY', target: 'preview', createdAt: 300 },
    { uid: 'd1', state: 'READY', target: 'production', createdAt: 200 },
    { uid: 'd0', state: 'READY', target: 'production', createdAt: 100 },
  ]);

  assert.equal(eligible.has('d4'), false);
  assert.equal(eligible.has('d3'), false);
  assert.equal(eligible.has('d2'), false);
  assert.equal(eligible.has('d1'), true);
  assert.equal(eligible.has('d0'), true);
});
