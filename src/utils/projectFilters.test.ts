import test from 'node:test';
import assert from 'node:assert/strict';
import type { Project } from '../types';
import { filterAndSortProjects } from './projectFilters.ts';

function makeProj(overrides: Partial<Project>): Project {
  return {
    id: 'p',
    ownerId: 'u',
    name: 'App',
    description: '',
    mode: 'build',
    entryFile: 'index.html',
    fileCount: 3,
    status: 'ready',
    createdAt: 1,
    updatedAt: 100,
    ...overrides,
  };
}

test('filterAndSortProjects floats pinned projects and hides archived by default', () => {
  const list = [
    makeProj({ id: '1', name: 'Newer', updatedAt: 500 }),
    makeProj({ id: '2', name: 'Pinned Old', updatedAt: 100, pinned: true }),
    makeProj({ id: '3', name: 'Archived', updatedAt: 900, archived: true }),
  ];

  const normal = filterAndSortProjects(list, {
    query: '',
    typeFilter: 'all',
    statusFilter: 'all',
    sortBy: 'updated',
  });
  assert.deepEqual(
    normal.map((p) => p.id),
    ['2', '1']
  );

  const archived = filterAndSortProjects(list, {
    query: '',
    typeFilter: 'all',
    statusFilter: 'archived',
    sortBy: 'updated',
  });
  assert.deepEqual(
    archived.map((p) => p.id),
    ['3']
  );
});

test('filterAndSortProjects filters by status and search query', () => {
  const list = [
    makeProj({ id: 'a', name: 'Budget Tracker', status: 'ready' }),
    makeProj({ id: 'b', name: 'Draft Site', status: 'draft' }),
  ];
  const drafts = filterAndSortProjects(list, {
    query: 'draft',
    typeFilter: 'all',
    statusFilter: 'draft',
    sortBy: 'name',
  });
  assert.deepEqual(
    drafts.map((p) => p.id),
    ['b']
  );
});
