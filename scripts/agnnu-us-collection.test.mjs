import assert from 'node:assert/strict';
import test from 'node:test';
import { watchUsCollection } from '../src/components/usCollection.js';

const tick = () => new Promise((resolve) => setImmediate(resolve));

test('Us feature collection restores pending items and hides deleted records offline', async () => {
  const changes = [];
  const loading = [];
  const pending = { id: 'kept', title: 'Edited offline', syncStatus: 'LOCAL_PENDING' };
  const created = { id: 'new', title: 'New offline', syncStatus: 'LOCAL_PENDING' };
  const unwatch = watchUsCollection({
    subscribe: () => () => {},
    cached: () => [{ id: 'kept', title: 'Old' }, { id: 'removed', title: 'Removed' }],
    reconcileRemote: async () => {},
    readLocal: async () => [pending, { id: 'removed', deletedAt: 1 }, created],
    onChange: (rows) => changes.push(rows),
    onLoading: (state) => loading.push(state)
  });
  await tick();
  assert.deepEqual(changes, [[created, pending]]);
  assert.deepEqual(loading, [true, false]);
  unwatch();
});

test('Us feature collection ignores stale loads and cleans up exactly once per visit', async () => {
  const changes = [];
  const listeners = new Set();
  const checks = [];
  const config = {
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    cached: () => [],
    reconcileRemote: async () => {},
    readLocal: () => new Promise((res) => checks.push(res)),
    onChange: (rows) => changes.push(rows),
    onLoading: () => {}
  };

  const unwatchFirst = watchUsCollection(config);
  assert.equal(listeners.size, 1);
  const [listener] = listeners;
  listener([{ id: 'old' }]);
  listener([{ id: 'new' }]);
  await tick();
  checks[2]([]);
  await tick();
  checks[1]([]);
  checks[0]([]);
  unwatchFirst();
  await tick();
  assert.deepEqual(changes, [[{ id: 'new' }]]);
  assert.equal(listeners.size, 0);

  const unwatchSecond = watchUsCollection(config);
  assert.equal(listeners.size, 1);
  unwatchSecond();
  checks[3]([{ id: 'after-exit', syncStatus: 'LOCAL_PENDING' }]);
  await tick();
  assert.equal(listeners.size, 0);
  assert.deepEqual(changes, [[{ id: 'new' }]]);
});
