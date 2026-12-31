// Run with node --test tests/sync.test.cjs (no project dependencies required).
const { test } = require("node:test");
const assert = require("node:assert/strict");
const vm = require("node:vm");
const fs = require("node:fs");
const path = require("node:path");
const { randomUUID } = require("node:crypto");

function journal() {
  const storage = {
    getItem(key) { return this[key] ?? null; },
    setItem(key, value) { this[key] = value; },
    removeItem(key) { delete this[key]; },
  };
  const script = fs.readFileSync(path.join(__dirname, "../sync.js"), "utf8");
  const Store = vm.runInNewContext(script + "\nAccountJournal", {
    localStorage: storage, crypto: { randomUUID }, SETLINE_SUPABASE: {},
  });
  return new Store("example", "owner", () => {});
}

test("an upload acknowledged after further typing keeps the newer edit pending", () => {
  const store = journal();
  const key = "draft.new";
  store.write(key, '"first set"');
  const [sent] = store.pending();
  store.write(key, '"second set"');
  store.receive({ key, revision: 1, version: sent.edit, body: sent.body }, sent);
  const [pending] = store.pending();
  assert.equal(pending.body, '"second set"');
  assert.equal(pending.base, sent.edit);
  assert.equal(pending.conflict, undefined);
  store.receive({ key, revision: 2, version: pending.edit, body: pending.body }, pending);
  assert.equal(store.pending().length, 0);
});

for (const keepLocal of [false, true]) {
  test("concurrent delete and edit can resolve to " + (keepLocal ? "this device" : "cloud"), () => {
    const store = journal();
    const key = "weight.2026-01-01";
    const first = { key, version: randomUUID(), revision: 1, body: '{"lb":150}' };
    store.receive(first);
    store.write(key, '{"lb":151}');
    const removed = { key, version: randomUUID(), revision: 2, body: null };
    store.receive(removed);
    store.receive(first); // A stale response must not resurrect the entry.
    assert.equal(store.record(key).conflict.body, null);
    store.resolve(key, keepLocal);
    assert.equal(store.read(key), keepLocal ? '{"lb":151}' : null);
    assert.equal(store.record(key).base, removed.version);
    assert.equal(store.pending().length, keepLocal ? 1 : 0);
  });
}
