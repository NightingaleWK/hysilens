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

test('direct cross-edition links define groups while supplemental links stay separate', () => {
  const data = fixture();
  data.items.find((item) => item.id === 'G1-07').links.push('E4-02');
  data.items.find((item) => item.id === 'G2-08').links = ['E4-02'];
  data.items.find((item) => item.id === 'F-01').links = ['G1-07'];
  const old = data.items.find((item) => item.id === 'E4-02');
  data.items.push({ ...old, id: 'E4-03', name: '测试警告乙', links: [] });
  const decoded = engine.decodeBank(data);
  const filters = engine.normalizeFilters({ level: 'all', topic: 'legacy' });

  assert.deepEqual(engine.comparisonGroups(decoded, filters, {}), [['G1-07', 'G2-08', 'E4-02']]);
  assert.deepEqual(engine.comparisonIds(decoded), ['G1-07', 'G2-08', 'E4-02']);
  assert.deepEqual(engine.comparisonVersions(decoded, 'E4-02'), ['G1-07', 'G2-08', 'E4-02']);
  assert.deepEqual(engine.comparisonVersions(decoded, 'G2-08'), ['G2-08', 'E4-02']);
  assert.deepEqual(engine.relatedSignIds(decoded, 'G1-07'), ['F-01']);
  assert.deepEqual(engine.relatedSignIds(decoded, 'F-01'), ['G1-07']);
  assert.deepEqual(engine.comparisonVersions(decoded, 'F-01'), []);
  assert.deepEqual(engine.comparisonVersions(decoded, 'E4-03'), []);
  const oldSource = engine.normalizeFilters({ level: 'all', source: 'E' });
  assert.deepEqual(engine.filterItems(decoded.items, oldSource, {}).map((item) => item.id), ['E4-02', 'E4-03']);
});

test('a comparison group is found through either edition and filters match one entry together', () => {
  const filters = (extra) => engine.normalizeFilters({ level: 'all', topic: 'legacy', ...extra });
  const pair = [['G1-07', 'E4-02']];

  assert.deepEqual(engine.comparisonGroups(bank, filters({ query: '测试警告乙' }), {}), pair);
  assert.deepEqual(engine.comparisonGroups(bank, filters({ query: '测试对照甲' }), {}), pair);
  assert.deepEqual(engine.comparisonGroups(bank, filters({ query: 'ｅ４-０２', source: 'E' }), {}), pair);
  assert.deepEqual(engine.comparisonGroups(bank, filters({ query: 'G1-07', source: 'E' }), {}), []);
  assert.deepEqual(engine.comparisonGroups(bank, filters({ unlearned: true, source: 'G' }), { 'G1-07': 'known' }), []);
  assert.deepEqual(engine.comparisonVersions(bank, 'G1-01'), []);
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

function start(state, kind, pool, options) {
  return engine.reduce(state, { type: 'start', run: engine.createRun(kind, pool, options) });
}

function runAction(state, type, fields = {}) {
  return { type, token: state.run.token, id: engine.currentId(state.run), ...fields };
}

function submit(state, ok) {
  const revealed = engine.reduce(state, runAction(state, 'reveal'));
  return engine.reduce(revealed, runAction(revealed, 'grade', { ok }));
}

test('practice takes the ordered union of selected scopes independently of catalog filters', () => {
  const state = engine.createState();
  assert.deepEqual(engine.practiceIds(bank, state.practice.scopes), allIds.slice(0, 6));
  assert.deepEqual(engine.practiceIds(bank, []), []);
  assert.deepEqual(engine.practiceIds(bank, ['legacy']), ['G1-07', 'E4-02']);

  let selected = engine.reduce(state, { type: 'practice', practice: { scopes: ['legacy', 'core', 'revised', 'revised'], quizCount: 7 } });
  const expected = allIds.slice(0, 6).concat(['G1-05', 'E4-02']);
  assert.deepEqual(engine.practiceIds(bank, selected.practice.scopes), expected);
  selected = engine.reduce(selected, { type: 'filters', filters: { level: 'all', topic: 'name', query: '不存在' } });
  assert.deepEqual(engine.practiceIds(bank, selected.practice.scopes), expected);
  assert.deepEqual(selected.practice, { scopes: ['core', 'revised', 'legacy'], quizCount: 7 });
  assert.deepEqual(engine.normalizePractice({ scopes: ['core', 'all'] }).scopes, ['all']);
  assert.deepEqual(engine.practiceIds(bank, ['all']), allIds);
});

test('quiz samples the selected number of unique questions within the available pool', () => {
  assert.equal(engine.createRun('quiz', [], { random: sample }), null);
  for (const [available, count, expected] of [[1, 7, 1], [4, undefined, 4], [9, undefined, 5], [9, 1, 1], [9, 7, 7], [9, 9, 9]]) {
    const pool = allIds.slice(0, available);
    const run = engine.createRun('quiz', pool.concat(pool[0]), { random: sample, count });
    assert.equal(run.order, 'random');
    assert.equal(run.queue.length, expected);
    assert.equal(new Set(run.queue).size, expected);
    assert.deepEqual(run.selection, pool);
    assert.ok(run.queue.every((id) => pool.includes(id)));
  }
  assert.equal(engine.quizCount(12, 0), 0);
  assert.notDeepEqual(engine.createRun('quiz', allIds, { random: () => 0 }).queue,
    engine.createRun('quiz', allIds, { random: () => .99 }).queue);
});

test('recitation and both review lists can run in bank order or shuffle the whole queue', () => {
  for (const kind of ['study', 'mistakes', 'stars']) {
    const ordered = engine.createRun(kind, allIds, { order: 'sequential' });
    const shuffled = engine.createRun(kind, allIds, { order: 'random', random: () => 0 });
    assert.deepEqual(ordered.queue, allIds);
    assert.notDeepEqual(shuffled.queue, allIds);
    assert.deepEqual(shuffled.queue.slice().sort(), allIds.slice().sort());
  }
});

test('jumping preserves per-question reveal and book position while grading advances to an unanswered question', () => {
  const [first, second, third] = allIds;
  let state = start(engine.createState(), 'study', allIds.slice(0, 3));
  assert.equal(engine.reduce(state, runAction(state, 'grade', { ok: false })), state);
  assert.equal(engine.reduce(state, runAction(state, 'navigate', { cursor: -1 })), state);

  state = engine.reduce(state, runAction(state, 'navigate', { cursor: 2, rememberBook: true }));
  assert.equal(engine.currentId(state.run), third);
  assert.equal(state.run.bookAnchor, 2);
  state = engine.reduce(state, runAction(state, 'reveal'));
  state = engine.reduce(state, runAction(state, 'navigate', { cursor: 0 }));
  assert.equal(state.run.answers[third], 'revealed');
  assert.equal(state.run.answers[first], undefined);
  assert.equal(engine.answeredCount(state.run), 0);
  assert.equal(engine.reduce(state, runAction(state, 'reveal', { id: second })), state);

  state = submit(state, false);
  assert.equal(engine.currentId(state.run), second);
  state = engine.reduce(state, runAction(state, 'navigate', { cursor: 2 }));
  assert.equal(state.run.answers[third], 'revealed');
  state = engine.reduce(state, runAction(state, 'grade', { ok: true }));
  assert.equal(engine.currentId(state.run), second);
  assert.equal(engine.answeredCount(state.run), 2);
  assert.equal(state.run.bookAnchor, 2);
  assert.equal(engine.runComplete(state.run), false);

  state = engine.reduce(state, runAction(state, 'book-anchor', { index: 1 }));
  state = submit(state, true);
  assert.equal(engine.runComplete(state.run), true);
  assert.equal(engine.answeredCount(state.run), 3);
  assert.equal(state.run.bookAnchor, 1);
  state = engine.reduce(state, runAction(state, 'navigate', { cursor: 0 }));
  assert.equal(state.run.answers[first], 'wrong');
  assert.equal(engine.reduce(state, runAction(state, 'grade', { ok: true })), state);
  assert.deepEqual(state.attempts[first], { correct: 0, wrong: 1, last: 'wrong' });
});

test('grading disregards actions from an earlier run even when the question and reveal state match', () => {
  const [id] = allIds;
  let state = start(engine.createState(), 'star', [id]);
  assert.equal(state.run, null);
  state = start(state, 'study', [id]);
  state = engine.reduce(state, runAction(state, 'reveal'));
  const stale = runAction(state, 'grade', { ok: false });
  state = start(state, 'study', [id]);
  state = engine.reduce(state, runAction(state, 'reveal'));
  assert.equal(engine.reduce(state, stale), state);
  assert.equal(state.attempts[id], undefined);
  const valid = runAction(state, 'grade', { ok: false });
  state = engine.reduce(state, valid);
  assert.equal(engine.reduce(state, valid), state);
  assert.deepEqual(state.attempts[id], { correct: 0, wrong: 1, last: 'wrong' });
});

test('wrong answers and stars have independent membership and share cumulative results', () => {
  const [id, other] = allIds;
  let state = engine.reduce(engine.createState(), { type: 'toggle-star', id });
  assert.deepEqual(engine.reviewIds(bank, state, 'stars'), [id]);
  assert.equal(state.attempts[id], undefined);
  state = submit(start(state, 'quiz', [other]), false);
  state = submit(start(state, 'study', [id]), false);
  assert.deepEqual(engine.reviewIds(bank, state, 'mistakes'), [id, other]);
  assert.deepEqual(engine.reviewIds(bank, state, 'stars'), [id]);

  state = submit(start(state, 'mistakes', [id]), true);
  assert.equal(state.mistakes[id], true);
  assert.equal(state.marks[id], 'known');
  assert.equal(state.attempts[id].last, 'correct');
  state = submit(start(state, 'stars', [id]), false);
  assert.equal(state.stars[id], true);
  assert.equal(state.marks[id], undefined);
  assert.equal(engine.reduce(state, { type: 'clear-correct', list: 'stars' }), state);
  state = submit(start(state, 'stars', [id]), true);
  assert.deepEqual(state.attempts[id], { correct: 2, wrong: 2, last: 'correct' });

  const run = state.run;
  state = engine.reduce(state, { type: 'clear-correct', list: 'mistakes' });
  assert.deepEqual(state.cleared.mistakes, [id]);
  assert.deepEqual(engine.reviewIds(bank, state, 'mistakes'), [other]);
  assert.deepEqual(engine.reviewIds(bank, state, 'stars'), [id]);
  state = engine.reduce(state, { type: 'clear-correct', list: 'stars' });
  assert.deepEqual(engine.reviewIds(bank, state, 'stars'), []);
  assert.equal(state.run, run);
  assert.deepEqual(state.attempts[id], { correct: 2, wrong: 2, last: 'correct' });
  state = engine.reduce(state, { type: 'undo-clear', list: 'mistakes' });
  assert.deepEqual(engine.reviewIds(bank, state, 'mistakes'), [id, other]);
  assert.deepEqual(engine.reviewIds(bank, state, 'stars'), []);
  state = engine.reduce(state, { type: 'undo-clear', list: 'stars' });
  assert.deepEqual(engine.reviewIds(bank, state, 'stars'), [id]);
  state = engine.reduce(state, { type: 'toggle-known', id });
  state = engine.reduce(state, { type: 'toggle-star', id });
  assert.equal(state.marks[id], undefined);
  assert.equal(state.stars[id], undefined);
  assert.equal(state.mistakes[id], true);
});

test('v2 round-trip restores the exact queue, current and revealed questions, and last book anchor', () => {
  let state = engine.reduce(engine.createState(), { type: 'practice', practice: { scopes: ['all'], quizCount: 8 } });
  state = start(state, 'quiz', allIds, { count: state.practice.quizCount, random: sample });
  state = submit(state, false);
  state = engine.reduce(state, runAction(state, 'reveal'));
  state = engine.reduce(state, runAction(state, 'navigate', { cursor: 6, rememberBook: true }));
  state = engine.reduce(state, { type: 'toggle-star', id: engine.currentId(state.run) });
  assert.equal(state.run.queue.length, 8);
  assert.equal(state.run.answers[state.run.queue[1]], 'revealed');
  assert.equal(state.run.answers[state.run.queue[6]], undefined);
  assert.deepEqual(engine.restoreState(JSON.stringify(state), bank), state);
});

test('v1 migration preserves known and wrong marks and counts only verifiable results once', () => {
  const [first, second, third, fourth] = allIds;
  const queue = [third, second, first, fourth, allIds[4]];
  const legacy = {
    schemaVersion: 1, filters: { level: 'all', topic: 'revised' },
    marks: { [third]: 'known', [second]: 'wrong', [fourth]: 'wrong' },
    run: { kind: 'quiz', selection: allIds, queue, results: [{ id: third, ok: true }, { id: second, ok: false }], revealed: true }
  };
  const restored = engine.restoreState(JSON.stringify(legacy), bank);
  assert.equal(restored.schemaVersion, 2);
  assert.deepEqual(restored.practice.scopes, ['revised']);
  assert.deepEqual(Object.keys(restored.marks), [third]);
  assert.deepEqual(engine.reviewIds(bank, restored, 'mistakes'), [second, fourth]);
  assert.equal(restored.attempts[fourth], undefined);
  assert.deepEqual(restored.attempts[third], { correct: 1, wrong: 0, last: 'correct' });
  assert.deepEqual(restored.attempts[second], { correct: 0, wrong: 1, last: 'wrong' });
  assert.deepEqual(restored.run.queue, queue);
  assert.equal(engine.currentId(restored.run), first);
  assert.equal(engine.answeredCount(restored.run), 2);
  assert.equal(restored.run.answers[first], 'revealed');
  assert.deepEqual(engine.restoreState(JSON.stringify(restored), bank), restored);

  const invalidSelection = engine.reconcileState({
    ...legacy, run: { ...legacy.run, selection: allIds.concat('G1-98') }
  }, bank);
  assert.equal(invalidSelection.run, null);
  assert.deepEqual(invalidSelection.attempts, restored.attempts);

  const review = { ...legacy, run: { kind: 'review', queue: [third], selection: [third], results: [{ id: third, ok: true }] } };
  const reviewed = engine.reconcileState(review, bank);
  assert.equal(reviewed.run.kind, 'mistakes');
  assert.equal(reviewed.run.order, 'sequential');
  assert.equal(engine.runComplete(reviewed.run), true);
});

test('replacing a catalog reconciles stats and preserves the intact sampled queue', () => {
  const [first, second] = allIds;
  let state = start(engine.createState(), 'quiz', allIds, { count: 1, random: () => .99 });
  state = submit(state, false);
  state = engine.reduce(state, { type: 'toggle-star', id: second });
  const data = fixture();
  const removed = allIds[6];
  data.items = data.items.filter((item) => item.id !== removed);
  state = engine.reconcileState(state, engine.decodeBank(data));
  assert.deepEqual(state.run.queue, [first]);
  assert.ok(!state.run.selection.includes(removed));
  assert.deepEqual(state.attempts[first], { correct: 0, wrong: 1, last: 'wrong' });

  data.items = data.items.filter((item) => item.id !== first);
  const fewer = engine.decodeBank(data);
  const restored = engine.reconcileState(state, fewer);
  assert.equal(restored.run, null);
  assert.deepEqual(engine.reviewIds(fewer, restored, 'mistakes'), []);
  assert.deepEqual(engine.reviewIds(fewer, restored, 'stars'), [second]);
  assert.equal(restored.attempts[first], undefined);
});

test('malformed or outdated progress preserves compatible records and rejects an unknown snapshot', () => {
  const [first, second] = allIds;
  const missing = 'G1-98';
  const invalidRun = {
    kind: 'study', selection: [first, missing], queue: [first, missing], results: [{ id: first, ok: false }], revealed: true
  };
  const stored = { schemaVersion: 1, filters: { topic: 'unknown' }, marks: { [first]: 'wrong', [second]: 'known', [missing]: 'known' }, run: invalidRun };
  const migrated = engine.reconcileState(stored, bank);
  assert.equal(migrated.run, null);
  assert.equal(migrated.filters.topic, 'all');
  assert.deepEqual(Object.keys(migrated.marks), [second]);
  assert.deepEqual(engine.reviewIds(bank, migrated, 'mistakes'), [first]);
  assert.deepEqual(migrated.attempts[first], { correct: 0, wrong: 1, last: 'wrong' });

  migrated.attempts[first] = { correct: 0, wrong: 3, last: 'correct' };
  migrated.attempts[second] = { correct: -1, wrong: 4, last: 'wrong' };
  assert.deepEqual(Object.keys(engine.reconcileState(migrated, bank).attempts), []);
  assert.throws(() => engine.restoreState('{"schemaVersion":42,"marks":{}}', bank), /Unsupported/);
  assert.throws(() => engine.restoreState('{', bank), SyntaxError);
});
