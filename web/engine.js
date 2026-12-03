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
  const itemId = /^(?:[GE]\d{1,3}-\d{1,3}|F-\d{1,3})$/;
  const htmlName = /\.html?$/i;
  const encodedImage = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/;
  const maxImageLength = 4 * 1024 * 1024;
  const itemTextFields = ['source', 'code', 'ref', 'name', 'purpose', 'place', 'oral', 'basis', 'note'];

  function record(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function inlineImage(value) {
    if (typeof value !== 'string' || value.length > maxImageLength) return false;
    const match = encodedImage.exec(value);
    if (!match || match[0].length !== value.length || match[2].length % 4 !== 0) return false;
    const header = atob(match[2].slice(0, 12));
    if (match[1] === 'png') return header.slice(0, 8) === '\x89PNG\r\n\x1a\n';
    return header.slice(0, 3) === '\xff\xd8\xff';
  }

  function validText(item, field) {
    const value = item[field];
    return typeof value === 'string' && value.length <= 4000 && (field === 'note' || Boolean(value.trim()));
  }

  function decodeBank(raw) {
    if (!record(raw) || raw.schemaVersion !== SCHEMA || typeof raw.fileName !== 'string' ||
        raw.fileName.length > 512 || !htmlName.test(raw.fileName) || !Array.isArray(raw.items) ||
        !raw.items.length || raw.items.length > 600) {
      throw new Error('Invalid sign catalog');
    }
    const byId = Object.create(null);
    const items = raw.items.map(function (item) {
      if (!record(item) || typeof item.id !== 'string' || !itemId.test(item.id) || byId[item.id] ||
          categories.indexOf(item.category) === -1 || levels.indexOf(item.priority) === -1 ||
          !Number.isSafeInteger(item.printed) || item.printed < 1 || !Number.isSafeInteger(item.page) || item.page < 1 ||
          !itemTextFields.every(function (field) { return validText(item, field); }) ||
          !Array.isArray(item.images) || !item.images.length || item.images.length > 4 ||
          !item.images.every(inlineImage) ||
          !Array.isArray(item.flags) || item.flags.length > 16 ||
          !item.flags.every(function (flag) { return typeof flag === 'string' && flag.length <= 120 && Boolean(flag.trim()); }) ||
          !Array.isArray(item.links) || item.links.length > 32 ||
          !item.links.every(function (id) { return typeof id === 'string' && itemId.test(id) && id !== item.id; })) {
        throw new Error('Invalid sign entry');
      }
      const entry = {
        id: item.id, category: item.category, priority: item.priority, printed: item.printed, page: item.page,
        images: item.images.slice(), flags: item.flags.slice(), links: Array.from(new Set(item.links))
      };
      itemTextFields.forEach(function (field) { entry[field] = item[field]; });
      byId[item.id] = entry;
      return entry;
    });
    if (items.some(function (item) { return item.links.some(function (id) { return !byId[id]; }); })) {
      throw new Error('Invalid related sign');
    }
    return { schemaVersion: SCHEMA, fileName: raw.fileName, items: items, byId: byId };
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

  function reconcileState(value, bank) {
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

  function restoreState(raw, bank) {
    return reconcileState(JSON.parse(raw), bank);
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
    restoreState: restoreState, reconcileState: reconcileState, reduce: reduce
  };
}));
