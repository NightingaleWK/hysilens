/* Shared by the classic WebView script and the Node regression tests. */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory();
  } else {
    root.HysilensEngine = factory();
  }
}(this, function () {
  'use strict';

  const CATALOG_SCHEMA = 1;
  const STUDY_SCHEMA = 2;
  const CATALOG_LIMIT = 600;
  const QUIZ_SIZE = 5;
  const levels = ['核心', '重点', '扩展', '对照'];
  const categories = ['警告', '禁止', '指令', '提示'];
  const topics = ['all', 'new', 'graphic', 'name', 'revised', 'legacy'];
  const sources = ['all', 'G', 'E', 'F'];
  const practiceScopes = ['core', 'revised', 'legacy'];
  const reviewLists = ['mistakes', 'stars'];
  const kinds = ['study', 'quiz'].concat(reviewLists);
  const answerStates = ['revealed', 'correct', 'wrong'];
  const itemId = /^(?:[GE]\d{1,3}-\d{1,3}|F-\d{1,3})$/;
  const htmlName = /\.html?$/i;
  const encodedImage = /^data:image\/(jpeg|png);base64,([A-Za-z0-9+/]+={0,2})$/;
  const maxImageLength = 4 * 1024 * 1024;
  const itemTextFields = ['source', 'code', 'ref', 'name', 'purpose', 'place', 'oral', 'basis', 'note'];

  function record(value) {
    return value !== null && typeof value === 'object' && !Array.isArray(value);
  }

  function validId(value) {
    return typeof value === 'string' && itemId.test(value);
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

  function indexRelations(items) {
    const order = Object.create(null);
    const counterparts = Object.create(null);
    const related = Object.create(null);
    items.forEach(function (item, index) {
      order[item.id] = index;
      counterparts[item.id] = new Set();
      related[item.id] = new Set();
    });

    items.forEach(function (item) {
      const source = item.id[0];
      item.links.forEach(function (id) {
        const target = id[0];
        if ((source === 'G' && target === 'E') || (source === 'E' && target === 'G')) {
          counterparts[item.id].add(id);
          counterparts[id].add(item.id);
        } else {
          related[item.id].add(id);
          if (source === 'F' || target === 'F') related[id].add(item.id);
        }
      });
    });

    const byBankOrder = function (left, right) { return order[left] - order[right]; };
    const byEdition = function (left, right) {
      if (left[0] === right[0]) return byBankOrder(left, right);
      return left[0] === 'G' ? -1 : 1;
    };
    const groups = [];
    const grouped = new Set();
    const versionsById = Object.create(null);
    const relatedById = Object.create(null);
    items.forEach(function (item) {
      const id = item.id;
      relatedById[id] = Array.from(related[id]).sort(byBankOrder);
      if (!counterparts[id].size) return;
      versionsById[id] = [id].concat(Array.from(counterparts[id])).sort(byEdition);
      if (grouped.has(id)) return;

      // The catalog displays a connected group. Details use only direct counterparts.
      const group = [id];
      grouped.add(id);
      for (let index = 0; index < group.length; index += 1) {
        counterparts[group[index]].forEach(function (neighbor) {
          if (grouped.has(neighbor)) return;
          grouped.add(neighbor);
          group.push(neighbor);
        });
      }
      groups.push(group.sort(byEdition));
    });
    return { groups: groups, versionsById: versionsById, relatedById: relatedById };
  }

  function decodeBank(raw) {
    if (!record(raw) || raw.schemaVersion !== CATALOG_SCHEMA || typeof raw.fileName !== 'string' ||
        raw.fileName.length > 512 || !htmlName.test(raw.fileName) || !Array.isArray(raw.items) ||
        !raw.items.length || raw.items.length > CATALOG_LIMIT) {
      throw new Error('Invalid sign catalog');
    }
    const byId = Object.create(null);
    const items = raw.items.map(function (item) {
      if (!record(item) || !validId(item.id) || byId[item.id] ||
          categories.indexOf(item.category) === -1 || levels.indexOf(item.priority) === -1 ||
          !Number.isSafeInteger(item.printed) || item.printed < 1 || !Number.isSafeInteger(item.page) || item.page < 1 ||
          !itemTextFields.every(function (field) { return validText(item, field); }) ||
          !Array.isArray(item.images) || !item.images.length || item.images.length > 4 ||
          !item.images.every(inlineImage) ||
          !Array.isArray(item.flags) || item.flags.length > 16 ||
          !item.flags.every(function (flag) { return typeof flag === 'string' && flag.length <= 120 && Boolean(flag.trim()); }) ||
          !Array.isArray(item.links) || item.links.length > 32 ||
          !item.links.every(function (id) { return validId(id) && id !== item.id; })) {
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
    return {
      schemaVersion: CATALOG_SCHEMA, fileName: raw.fileName, items: items, byId: byId, relations: indexRelations(items)
    };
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

  function comparisonGroups(bank, filters, progress) {
    const matches = filterItems(bank.items, Object.assign({}, filters, { topic: 'all' }), progress);
    const matchingIds = new Set(matches.map(function (item) { return item.id; }));
    return bank.relations.groups.filter(function (group) {
      return group.some(function (id) { return matchingIds.has(id); });
    });
  }

  function comparisonIds(bank) {
    return bank.items.filter(function (item) { return bank.relations.versionsById[item.id]; })
      .map(function (item) { return item.id; });
  }

  function comparisonVersions(bank, id) {
    return bank.relations.versionsById[id] || [];
  }

  function relatedSignIds(bank, id) {
    return bank.relations.relatedById[id] || [];
  }

  function quizCount(value, available) {
    const count = Number.isSafeInteger(value) && value > 0 ? value : QUIZ_SIZE;
    const limit = Number.isSafeInteger(available) && available >= 0 ? available : CATALOG_LIMIT;
    return Math.min(count, limit);
  }

  function normalizeScopes(value) {
    if (!Array.isArray(value)) return ['core'];
    if (value.indexOf('all') !== -1) return ['all'];
    return practiceScopes.filter(function (scope) { return value.indexOf(scope) !== -1; });
  }

  function normalizePractice(value) {
    const options = record(value) ? value : {};
    const scopes = normalizeScopes(options.scopes);
    return { scopes: scopes.length ? scopes : ['core'], quizCount: quizCount(options.quizCount) };
  }

  function practiceIds(bank, scopes) {
    const selected = normalizeScopes(scopes);
    if (selected[0] === 'all') return bank.items.map(function (item) { return item.id; });
    const core = selected.indexOf('core') !== -1;
    const revised = selected.indexOf('revised') !== -1;
    const comparisons = new Set(selected.indexOf('legacy') !== -1 ? comparisonIds(bank) : []);
    return bank.items.filter(function (item) {
      return (core && item.priority === '核心') || (revised && matchesTopic(item, 'revised')) || comparisons.has(item.id);
    }).map(function (item) { return item.id; });
  }

  function reviewIds(bank, state, list) {
    if (reviewLists.indexOf(list) === -1) return [];
    return bank.items.filter(function (item) { return state[list][item.id] === true; })
      .map(function (item) { return item.id; });
  }

  function createState() {
    return {
      schemaVersion: STUDY_SCHEMA, filters: normalizeFilters(), practice: normalizePractice(),
      marks: Object.create(null), mistakes: Object.create(null), stars: Object.create(null),
      attempts: Object.create(null), cleared: { mistakes: [], stars: [] }, run: null
    };
  }

  function createRun(kind, pool, options) {
    if (kinds.indexOf(kind) === -1 || !Array.isArray(pool)) return null;
    const selection = Array.from(new Set(pool.filter(validId)));
    if (!selection.length || selection.length > CATALOG_LIMIT) return null;
    const settings = options || {};
    const order = kind === 'quiz' || settings.order === 'random' ? 'random' : 'sequential';
    const queue = selection.slice();
    if (order === 'random') {
      const sample = settings.random || Math.random;
      for (let index = queue.length - 1; index > 0; index -= 1) {
        const swap = Math.floor(sample() * (index + 1));
        const item = queue[index];
        queue[index] = queue[swap];
        queue[swap] = item;
      }
    }
    if (kind === 'quiz') queue.length = quizCount(settings.count, queue.length);
    return {
      kind: kind, order: order, selection: selection, queue: queue,
      cursor: 0, bookAnchor: null, answers: Object.create(null)
    };
  }

  function currentId(run) {
    return run ? run.queue[run.cursor] : undefined;
  }

  function graded(answer) {
    return answer === 'correct' || answer === 'wrong';
  }

  function answeredCount(run) {
    if (!run) return 0;
    return Object.keys(run.answers).filter(function (id) { return graded(run.answers[id]); }).length;
  }

  function runComplete(run) {
    return Boolean(run) && answeredCount(run) === run.queue.length;
  }

  function validIndex(index, queue) {
    return Number.isSafeInteger(index) && index >= 0 && index < queue.length;
  }

  function validIds(ids) {
    return Array.isArray(ids) && ids.length > 0 && ids.length <= CATALOG_LIMIT &&
      new Set(ids).size === ids.length && ids.every(validId);
  }

  function validPool(run) {
    if (!validIds(run.queue) || !validIds(run.selection)) return false;
    const chosen = new Set(run.selection);
    return run.queue.every(function (id) { return chosen.has(id); });
  }

  function restoreRun(run, byId) {
    if (!record(run) || kinds.indexOf(run.kind) === -1 || !validPool(run) || !record(run.answers) ||
        !validIndex(run.cursor, run.queue) || run.queue.some(function (id) { return !byId[id]; }) ||
        (run.kind !== 'quiz' && run.queue.length !== run.selection.length)) return null;

    const answers = Object.create(null);
    run.queue.forEach(function (id) {
      if (answerStates.indexOf(run.answers[id]) !== -1) answers[id] = run.answers[id];
    });
    return {
      token: Number.isSafeInteger(run.token) && run.token > 0 ? run.token : 1,
      kind: run.kind, order: run.kind === 'quiz' || run.order === 'random' ? 'random' : 'sequential',
      selection: run.selection.filter(function (id) { return byId[id]; }), queue: run.queue.slice(),
      cursor: run.cursor, bookAnchor: validIndex(run.bookAnchor, run.queue) ? run.bookAnchor : null, answers: answers
    };
  }

  function migratePractice(filters) {
    if (filters.level !== 'all' || filters.category !== 'all' || filters.source !== 'all' ||
        filters.unlearned || filters.query.trim()) return normalizePractice();
    const scope = filters.topic === 'all' ? 'all' : filters.topic;
    return normalizePractice({ scopes: [scope] });
  }

  function migrateRun(run, state, byId) {
    if (!record(run) || ['study', 'quiz', 'review'].indexOf(run.kind) === -1 || !validIds(run.queue) ||
        !Array.isArray(run.results) || run.results.length > run.queue.length ||
        run.results.some(function (result, index) {
          return !record(result) || result.id !== run.queue[index] || typeof result.ok !== 'boolean';
        })) return null;

    const answers = Object.create(null);
    run.results.forEach(function (result) {
      if (!byId[result.id]) return;
      const answer = result.ok ? 'correct' : 'wrong';
      answers[result.id] = answer;
      state.attempts[result.id] = { correct: Number(result.ok), wrong: Number(!result.ok), last: answer };
    });
    if (!validPool(run) || run.selection.some(function (id) { return !byId[id]; })) return null;
    const size = run.kind === 'quiz' ? quizCount(QUIZ_SIZE, run.selection.length) : run.selection.length;
    if (run.queue.length !== size) return null;

    const cursor = Math.min(run.results.length, run.queue.length - 1);
    if (run.results.length < run.queue.length && run.revealed === true) answers[run.queue[cursor]] = 'revealed';
    return restoreRun({
      token: 1, kind: run.kind === 'review' ? 'mistakes' : run.kind, selection: run.selection, queue: run.queue,
      cursor: cursor, answers: answers
    }, byId);
  }

  function storedAttempts(value) {
    if (!record(value) || !graded(value.last) ||
        !Number.isSafeInteger(value.correct) || value.correct < 0 ||
        !Number.isSafeInteger(value.wrong) || value.wrong < 0 || !value[value.last]) return undefined;
    return { correct: value.correct, wrong: value.wrong, last: value.last };
  }

  function reconcileState(value, bank) {
    if (!record(value) || !record(value.marks)) throw new Error('Unsupported progress format');
    const state = createState();
    const byId = bank.byId;
    state.filters = normalizeFilters(value.filters);
    bank.items.forEach(function (item) {
      if (value.marks[item.id] === 'known') state.marks[item.id] = 'known';
    });

    if (value.schemaVersion === 1) {
      state.practice = migratePractice(state.filters);
      bank.items.forEach(function (item) {
        if (value.marks[item.id] === 'wrong') state.mistakes[item.id] = true;
      });
      state.run = migrateRun(value.run, state, byId);
      return state;
    }

    if (value.schemaVersion !== STUDY_SCHEMA || !record(value.mistakes) ||
        !record(value.stars) || !record(value.attempts)) throw new Error('Unsupported progress format');
    state.practice = normalizePractice(value.practice);
    bank.items.forEach(function (item) {
      const id = item.id;
      if (value.mistakes[id] === true) state.mistakes[id] = true;
      if (value.stars[id] === true) state.stars[id] = true;
      const counts = storedAttempts(value.attempts[id]);
      if (counts) state.attempts[id] = counts;
    });
    if (record(value.cleared)) {
      reviewLists.forEach(function (list) {
        if (Array.isArray(value.cleared[list])) {
          state.cleared[list] = Array.from(new Set(value.cleared[list].filter(function (id) {
            return typeof id === 'string' && byId[id];
          })));
        }
      });
    }
    state.run = restoreRun(value.run, byId);
    return state;
  }

  function restoreState(raw, bank) {
    return reconcileState(JSON.parse(raw), bank);
  }

  function withEntry(previous, id, value) {
    const next = Object.assign(Object.create(null), previous);
    if (value === undefined) delete next[id];
    else next[id] = value;
    return next;
  }

  function clearReview(state, list) {
    if (reviewLists.indexOf(list) === -1) return state;
    const removed = Object.keys(state[list]).filter(function (id) {
      return state.attempts[id] && state.attempts[id].last === 'correct';
    });
    if (!removed.length) return state;
    const members = Object.assign(Object.create(null), state[list]);
    removed.forEach(function (id) { delete members[id]; });
    return Object.assign({}, state, {
      [list]: members, cleared: Object.assign({}, state.cleared, { [list]: removed })
    });
  }

  function undoClear(state, list) {
    if (reviewLists.indexOf(list) === -1 || !state.cleared[list].length) return state;
    const members = Object.assign(Object.create(null), state[list]);
    state.cleared[list].forEach(function (id) { members[id] = true; });
    return Object.assign({}, state, {
      [list]: members, cleared: Object.assign({}, state.cleared, { [list]: [] })
    });
  }

  function withRun(state, changes) {
    return Object.assign({}, state, { run: Object.assign({}, state.run, changes) });
  }

  function nextUnanswered(run, answers) {
    for (let offset = 1; offset < run.queue.length; offset += 1) {
      const index = (run.cursor + offset) % run.queue.length;
      if (!graded(answers[run.queue[index]])) return index;
    }
    return run.cursor;
  }

  function grade(state, action) {
    const run = state.run;
    const id = currentId(run);
    if (!id || run.token !== action.token || id !== action.id || run.answers[id] !== 'revealed' ||
        typeof action.ok !== 'boolean') return state;

    const answer = action.ok ? 'correct' : 'wrong';
    const answers = withEntry(run.answers, id, answer);
    const previous = state.attempts[id] || { correct: 0, wrong: 0 };
    const counts = Object.assign({}, previous, {
      [answer]: Math.min(Number.MAX_SAFE_INTEGER, previous[answer] + 1), last: answer
    });
    return Object.assign({}, state, {
      marks: withEntry(state.marks, id, action.ok ? 'known' : undefined),
      mistakes: action.ok || state.mistakes[id] ? state.mistakes : withEntry(state.mistakes, id, true),
      attempts: withEntry(state.attempts, id, counts),
      run: Object.assign({}, run, { answers: answers, cursor: nextUnanswered(run, answers) })
    });
  }

  function reduce(state, action) {
    const run = state.run;
    switch (action.type) {
      case 'filters':
        return Object.assign({}, state, { filters: normalizeFilters(action.filters) });
      case 'practice':
        return Object.assign({}, state, { practice: normalizePractice(action.practice) });
      case 'toggle-known':
        if (!validId(action.id)) return state;
        return Object.assign({}, state, { marks: withEntry(state.marks, action.id, state.marks[action.id] ? undefined : 'known') });
      case 'toggle-star':
        if (!validId(action.id)) return state;
        return Object.assign({}, state, { stars: withEntry(state.stars, action.id, state.stars[action.id] ? undefined : true) });
      case 'clear-correct':
        return clearReview(state, action.list);
      case 'undo-clear':
        return undoClear(state, action.list);
      case 'start': {
        if (!action.run) return state;
        const token = run && run.token < Number.MAX_SAFE_INTEGER ? run.token + 1 : 1;
        return Object.assign({}, state, { run: Object.assign({}, action.run, { token: token }) });
      }
      case 'navigate': {
        if (!run || run.token !== action.token || !validIndex(action.cursor, run.queue)) return state;
        const anchor = action.rememberBook ? action.cursor : run.bookAnchor;
        if (action.cursor === run.cursor && anchor === run.bookAnchor) return state;
        return withRun(state, { cursor: action.cursor, bookAnchor: anchor });
      }
      case 'book-anchor':
        if (!run || run.token !== action.token || !validIndex(action.index, run.queue) || action.index === run.bookAnchor) return state;
        return withRun(state, { bookAnchor: action.index });
      case 'reveal': {
        const id = currentId(run);
        if (!id || run.token !== action.token || id !== action.id || run.answers[id]) return state;
        return withRun(state, { answers: withEntry(run.answers, id, 'revealed') });
      }
      case 'grade':
        return grade(state, action);
      default: return state;
    }
  }

  return {
    QUIZ_SIZE: QUIZ_SIZE, decodeBank: decodeBank, normalizeFilters: normalizeFilters,
    filterItems: filterItems, createState: createState, createRun: createRun, currentId: currentId,
    answeredCount: answeredCount, runComplete: runComplete, normalizePractice: normalizePractice,
    practiceIds: practiceIds, quizCount: quizCount, reviewIds: reviewIds,
    comparisonGroups: comparisonGroups, comparisonIds: comparisonIds,
    comparisonVersions: comparisonVersions, relatedSignIds: relatedSignIds,
    restoreState: restoreState, reconcileState: reconcileState, reduce: reduce
  };
}));
