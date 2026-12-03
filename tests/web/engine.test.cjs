'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const engine = require('../../web/engine.js');
const { fixture } = require('./fixture.cjs');

const bank = engine.decodeBank(fixture());
const allIds = bank.items.map((item) => item.id);
const sample = () => 0.83;

function listing(filters, marks = {}) {
  return engine.filterItems(bank.items, engine.normalizeFilters(filters), marks).map((item) => item.id);
}

test('catalog uses the core range with intersection filters and searchable names and IDs', () => {
  assert.deepEqual(listing(), allIds.slice(0, 6));
  assert.deepEqual(listing({ level: 'all', category: '禁止', source: 'G', unlearned: true }, { 'G2-08': 'known' }), ['G2-09']);
  assert.deepEqual(listing({ query: ' ｇ１-０７  ' }), ['G1-07']);
  assert.deepEqual(listing({ query: '测试警告乙' }), ['G1-07']);
  assert.deepEqual(listing({ query: '找不到此条目' }), []);
});

test('revision flags can overlap and the 2013 source scope is independent of priority', () => {
  assert.deepEqual(listing({ level: 'all', topic: 'new' }), ['G1-07']);
  assert.deepEqual(listing({ level: 'all', topic: 'graphic' }), ['G1-07', 'G1-05']);
  assert.deepEqual(listing({ level: 'all', topic: 'name' }), ['G2-08']);
  assert.deepEqual(listing({ level: 'all', topic: 'revised' }), ['G1-07', 'G2-08', 'G1-05']);
  assert.deepEqual(listing({ level: 'all', topic: 'legacy' }), ['E4-02']);
  assert.deepEqual(listing({ level: '核心', topic: 'legacy' }), []);
});

test('a broken catalog, nonlocal or mislabeled image, duplicate ID, or missing related entry is rejected', () => {
  for (const path of ['https://example.invalid/sign.png', 'data/images/../sign.png', 'file:///sign.png',
    'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,iVBORw0KGgo=',
    'data:image/png;base64,iVBORw0KGgo=\n', 'data:image/png;base64,not-a-PNG']) {
    const data = fixture();
    data.items[0].images[0] = path;
    assert.throws(() => engine.decodeBank(data), /Invalid sign entry/);
  }
  const data = fixture();
  data.items[1].links = ['G1-00'];
  assert.throws(() => engine.decodeBank(data), /Invalid related sign/);
  const duplicate = fixture();
  duplicate.items.push(duplicate.items[0]);
  assert.throws(() => engine.decodeBank(duplicate), /Invalid sign entry/);
  const invalidPage = fixture();
  invalidPage.items[0].page = '2';
  assert.throws(() => engine.decodeBank(invalidPage), /Invalid sign entry/);
  assert.throws(() => engine.decodeBank({ items: [] }), /Invalid sign catalog/);
});

test('random quiz is capped at five unique items and uses the actual available count', () => {
  assert.equal(engine.createRun('quiz', [], sample), null);
  for (const size of [1, 4, 5, 9]) {
    const pool = allIds.slice(0, size);
    const run = engine.createRun('quiz', pool.concat(pool[0]), sample);
    assert.equal(run.queue.length, Math.min(size, 5));
    assert.equal(new Set(run.queue).size, run.queue.length);
    assert.deepEqual(run.selection, pool);
    assert.ok(run.queue.every((id) => pool.includes(id)));
  }
  assert.notDeepEqual(engine.createRun('quiz', allIds, () => 0).queue, engine.createRun('quiz', allIds, () => .99).queue);
});

test('self-grading requires a revealed current item and handles duplicate events', () => {
  const id = allIds[0];
  const nextId = allIds[1];
  let state = engine.reduce(engine.createState(), { type: 'start', run: engine.createRun('study', [id, nextId]) });
  assert.equal(engine.reduce(state, { type: 'grade', id, ok: false }), state);
  state = engine.reduce(state, { type: 'reveal' });
  assert.equal(engine.reduce(state, { type: 'grade', id: nextId, ok: true }), state);
  state = engine.reduce(state, { type: 'grade', id, ok: false });
  assert.equal(state.marks[id], 'wrong');
  assert.equal(engine.currentId(state.run), nextId);
  assert.equal(state.run.revealed, false);
  assert.equal(engine.reduce(state, { type: 'grade', id, ok: false }), state);
  state = engine.reduce(state, { type: 'reveal' });
  state = engine.reduce(state, { type: 'grade', id: nextId, ok: true });
  assert.equal(state.marks[nextId], 'known');
  assert.equal(engine.currentId(state.run), undefined);
  assert.equal(state.run.results.length, 2);
  state = engine.reduce(state, { type: 'start', run: engine.createRun('review', [id]) });
  state = engine.reduce(state, { type: 'reveal' });
  state = engine.reduce(state, { type: 'grade', id, ok: true });
  assert.equal(state.marks[id], 'known');
  state = engine.reduce(state, { type: 'toggle-mark', id, mark: 'known' });
  assert.equal(state.marks[id], undefined);
});

test('reload restores one snapshot of marks, filters, exact queue and revealed position', () => {
  const run = engine.createRun('quiz', allIds, sample);
  let state = engine.reduce(engine.createState(), { type: 'filters', filters: { level: 'all', query: '测试' } });
  state = engine.reduce(state, { type: 'start', run });
  state = engine.reduce(state, { type: 'reveal' });
  state = engine.reduce(state, { type: 'grade', id: run.queue[0], ok: false });
  state = engine.reduce(state, { type: 'reveal' });
  const restored = engine.restoreState(JSON.stringify(state), bank);
  assert.deepEqual(restored, state);
  assert.equal(engine.currentId(restored.run), run.queue[1]);
  assert.equal(restored.run.revealed, true);
});

test('malformed and outdated progress leaves readable entries usable', () => {
  const run = engine.createRun('study', allIds);
  run.queue[0] = 'G1-98';
  const stored = { schemaVersion: 1, filters: { topic: 'unknown' }, marks: { 'G1-01': 'wrong', 'G1-98': 'known' }, run };
  const state = engine.restoreState(JSON.stringify(stored), bank);
  assert.equal(state.run, null);
  assert.equal(state.filters.topic, 'all');
  assert.deepEqual(Object.keys(state.marks), ['G1-01']);
  assert.throws(() => engine.restoreState('{"schemaVersion":42}', bank), /Unsupported/);
  assert.throws(() => engine.restoreState('{', bank), SyntaxError);
});
