import test from 'node:test';
import assert from 'node:assert/strict';
import { getWorkspaceStatus } from './workspaceStatus';

test('generation takes precedence over loading and other statuses', () => {
  assert.deepEqual(
    getWorkspaceStatus({ isGenerating: true, isLoading: true, issueCount: 2, fileCount: 4 }),
    { label: 'Building', detail: 'AI is updating your project', tone: 'busy' }
  );
});

test('loading is shown while project data is being fetched', () => {
  assert.deepEqual(
    getWorkspaceStatus({ isGenerating: false, isLoading: true, issueCount: 0, fileCount: 0 }),
    { label: 'Loading', detail: 'Getting your project ready', tone: 'muted' }
  );
});

test('issues are surfaced without pretending the preview is healthy', () => {
  assert.deepEqual(
    getWorkspaceStatus({ isGenerating: false, isLoading: false, issueCount: 2, fileCount: 4 }),
    { label: 'Needs attention', detail: '2 checks to review', tone: 'warning' }
  );
});

test('an empty project is described as waiting for its first build', () => {
  assert.deepEqual(
    getWorkspaceStatus({ isGenerating: false, isLoading: false, issueCount: 0, fileCount: 0 }),
    { label: 'Ready to start', detail: 'Your first build starts here', tone: 'muted' }
  );
});

test('a project with files and no reported issues is ready', () => {
  assert.deepEqual(
    getWorkspaceStatus({ isGenerating: false, isLoading: false, issueCount: 0, fileCount: 3 }),
    { label: 'Workspace ready', detail: '3 project files', tone: 'success' }
  );
});
