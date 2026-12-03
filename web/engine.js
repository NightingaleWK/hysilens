/* Shared by the classic WebView script and the Node regression tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HysilensEngine = factory();
  }
}(this, function () {
  'use strict';

  const SCHEMA = 1;
  const QUIZ_SIZE = 5;
  const levels = ['核心', '重点', '扩展', '对照'];
  const categories = ['警告', '禁止', '指令', '提示'];
  const topics = ['all', 'new', 'graphic', 'name', 'revised', 'legacy'];
  const sources = ['all', 'G', 'E', 'F'];
  const marks = ['known', 'wrong'];
  const kinds = ['study', 'quiz', 'review'];
  const localImage = /^data\/images\/[A-Za-z0-9_.-]+\.(?:jpg|jpeg|png|webp)$/i;
  const itemId = /^(?:[GE]\d+-\d+|F-\d+)$/;
  const itemTextFields = ['source', 'code', 'ref', 'name', 'purpose', 'place', 'oral', 'basis', 'note'];

  function record(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function decodeBank(raw) {
    if (!record(raw) || raw.schemaVersion !== SCHEMA || typeof raw.contentVersion !== 'string' ||
        ['study', 'fixture'].indexOf(raw.kind) === -1 || !Array.isArray(raw.items) || !raw.items.length) {
      throw new Error('Invalid sign catalog');
    }
    const byId = Object.create(null);
    const items = raw.items.map(function (item) {
      if (!record(item) || typeof item.id !== 'string' || !itemId.test(item.id) || byId[item.id] ||
          categories.indexOf(item.category) === -1 || levels.indexOf(item.priority) === -1 ||
          !itemTextFields.every(function (field) { return typeof item[field] === 'string'; }) ||
          !Array.isArray(item.images) || !item.images.length ||
          !item.images.every(function (path) { return typeof path === 'string' && localImage.test(path); }) ||
          !Array.isArray(item.flags) || !item.flags.every(function (flag) { return typeof flag === 'string'; }) ||
          !Array.isArray(item.links) || !item.links.every(function (id) { return typeof id === 'string'; })) {
        throw new Error('Invalid sign entry');
      }
      byId[item.id] = item;
      return item;
    });
    if (items.some(function (item) { return item.links.some(function (id) { return !byId[id]; }); })) {
      throw new Error('Invalid related sign');
    }
    return { items: items, byId: byId, kind: raw.kind, contentVersion: raw.contentVersion };
  }

  function pick(value, choices, fallback) {
    return choices.indexOf(value) === -1 ? fallback : value;
  }

  function normalizeFilters(raw) {
    const filters = record(raw) ? raw : {};
    return {
      level: pick(filters.level, ['all'].concat(levels), '核心'),
      topic: pick(filters.topic, topics, 'all'),
      category: pick(filters.category, ['all'].concat(categories), 'all'),
      source: pick(filters.source, sources, 'all'),
      unlearned: filters.unlearned === true,
      query: typeof filters.query === 'string' ? filters.query.slice(0, 100) : ''
    };
  }

  function matchesTopic(item, topic) {
    switch (topic) {
      case 'new': return item.flags.indexOf('新增') !== -1;
      case 'graphic': return item.flags.indexOf('图样修改') !== -1;
      case 'name': return item.flags.indexOf('名称变更') !== -1;
      case 'revised': return ['新增', '图样修改', '名称变更'].some(function (flag) {
        return item.flags.indexOf(flag) !== -1;
      });
      case 'legacy': return item.id[0] === 'E';
      default: return true;
    }
  }

  function searchable(text) {
    return text.normalize('NFKC').toLowerCase();
  }

  function filterItems(items, filters, progress) {
    const query = searchable(filters.query.trim());
    return items.filter(function (item) {
      if (filters.level !== 'all' && item.priority !== filters.level) return false;
      if (filters.category !== 'all' && item.category !== filters.category) return false;
      if (filters.source !== 'all' && item.id[0] !== filters.source) return false;
      if (filters.unlearned && progress[item.id] === 'known') return false;
      if (!matchesTopic(item, filters.topic)) return false;
      return !query || searchable([
        item.id, item.name, item.code, item.source, item.category, item.purpose, item.place
      ].concat(item.flags).join(' ')).indexOf(query) !== -1;
    });
  }

  function createState() {
    return { schemaVersion: SCHEMA, filters: normalizeFilters(), marks: Object.create(null), run: null };
  }

  function createRun(kind, pool, random) {
    if (kinds.indexOf(kind) === -1) return null;
    const selection = Array.from(new Set(pool));
    if (!selection.length) return null;
    let queue = selection.slice();
    if (kind === 'quiz') {
      const sample = random || Math.random;
      for (let index = queue.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(sample() * (index + 1));
        const item = queue[index];
        queue[index] = queue[swap];
        queue[swap] = item;
      }
      queue = queue.slice(0, QUIZ_SIZE);
    }
    return { kind: kind, selection: selection, queue: queue, results: [], revealed: false };
  }

  function currentId(run) {
    return run ? run.queue[run.results.length] : undefined;
  }

  function restoreRun(run, byId) {
    if (!record(run) || kinds.indexOf(run.kind) === -1 || !Array.isArray(run.queue) ||
        !Array.isArray(run.selection) || !Array.isArray(run.results) || !run.queue.length ||
        run.results.length > run.queue.length ||
        (run.kind === 'quiz' && run.queue.length !== Math.min(run.selection.length, QUIZ_SIZE))) return null;

    const chosen = new Set(run.selection);
    const queued = new Set(run.queue);
    if (chosen.size !== run.selection.length || queued.size !== run.queue.length ||
        run.queue.some(function (id) { return typeof id !== 'string' || !byId[id] || !chosen.has(id); }) ||
        run.selection.some(function (id) { return typeof id !== 'string' || !byId[id]; }) ||
        run.results.some(function (result, index) {
          return !record(result) || result.id !== run.queue[index] || typeof result.ok !== 'boolean';
        })) return null;

    return {
      kind: run.kind, selection: run.selection.slice(), queue: run.queue.slice(), results: run.results.slice(),
      revealed: run.results.length < run.queue.length && run.revealed === true
    };
  }

  function restoreState(raw, bank) {
    const value = JSON.parse(raw);
    if (!record(value) || value.schemaVersion !== SCHEMA || !record(value.marks)) {
      throw new Error('Unsupported progress format');
    }
    const state = createState();
    state.filters = normalizeFilters(value.filters);
    Object.keys(value.marks).forEach(function (id) {
      if (bank.byId[id] && marks.indexOf(value.marks[id]) !== -1) state.marks[id] = value.marks[id];
    });
    state.run = restoreRun(value.run, bank.byId);
    return state;
  }

  function withMark(previous, id, mark) {
    const next = Object.assign(Object.create(null), previous);
    if (mark) next[id] = mark;
    else delete next[id];
    return next;
  }

  function reduce(state, action) {
    const run = state.run;
    switch (action.type) {
      case 'filters':
        return Object.assign({}, state, { filters: normalizeFilters(action.filters) });
      case 'toggle-mark': {
        if (!itemId.test(action.id) || marks.indexOf(action.mark) === -1) return state;
        const mark = state.marks[action.id] === action.mark ? null : action.mark;
        return Object.assign({}, state, { marks: withMark(state.marks, action.id, mark) });
      }
      case 'start':
        return action.run ? Object.assign({}, state, { run: action.run }) : state;
      case 'reveal':
        if (!currentId(run) || run.revealed) return state;
        return Object.assign({}, state, { run: Object.assign({}, run, { revealed: true }) });
      case 'grade': {
        const id = currentId(run);
        if (!id || !run.revealed || id !== action.id || typeof action.ok !== 'boolean') return state;
        return Object.assign({}, state, {
          marks: withMark(state.marks, id, action.ok ? 'known' : 'wrong'),
          run: Object.assign({}, run, { results: run.results.concat({ id: id, ok: action.ok }), revealed: false })
        });
      }
      default: return state;
    }
  }

  return {
    QUIZ_SIZE: QUIZ_SIZE, decodeBank: decodeBank, normalizeFilters: normalizeFilters,
    filterItems: filterItems, createState: createState, createRun: createRun, currentId: currentId,
    restoreState: restoreState, reduce: reduce
  };
}));
