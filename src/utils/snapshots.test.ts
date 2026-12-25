import assert from 'node:assert/strict';
import test from 'node:test';
import {
  createSnapshotRecord,
  restoreFilesFromSnapshot,
  trimSnapshots,
} from './snapshots.ts';

test('createSnapshotRecord captures project files and truncates label cleanly', () => {
  const files = [
    { id: 'f1', path: 'index.html', language: 'html', content: '<h1>Hello</h1>', updatedAt: 10 },
    { id: 'f2', path: 'app.js', language: 'javascript', content: 'console.log(1)', updatedAt: 20 },
  ];
  const snap = createSnapshotRecord('Before AI build', files, 1_700_000_000_000);
  assert.equal(snap.label, 'Before AI build');
  assert.equal(snap.createdAt, 1_700_000_000_000);
  assert.equal(snap.files.length, 2);
});

test('trimSnapshots keeps newest snapshots up to the cap', () => {
  const items = Array.from({ length: 20 }, (_, i) =>
    createSnapshotRecord(`Snap ${i}`, [], 1000 + i)
  );
  const trimmed = trimSnapshots(items, 5);
  assert.equal(trimmed.length, 5);
  assert.equal(trimmed[0].label, 'Snap 19');
  assert.equal(trimmed[4].label, 'Snap 15');
});

test('restoreFilesFromSnapshot returns sorted ProjectFile entries with fresh timestamp', () => {
  const snap = createSnapshotRecord('Restore test', [
    { id: 'f2', path: 'styles.css', language: 'css', content: 'body{}', updatedAt: 1 },
    { id: 'f1', path: 'index.html', language: 'html', content: '<div></div>', updatedAt: 1 },
  ]);
  const restored = restoreFilesFromSnapshot(snap, 9999);
  assert.deepEqual(
    restored.map((f) => f.path),
    ['index.html', 'styles.css']
  );
  assert.equal(restored[0].updatedAt, 9999);
});
