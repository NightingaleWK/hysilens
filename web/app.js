(function (engine, library) {
  'use strict';

  const $ = function (id) { return document.getElementById(id); };
  const main = $('main');
  const view = $('view');
  const fileInput = $('catalog-file');
  const storageKey = 'hysilens.study.v2';
  const legacyStorageKey = 'hysilens.study.v1';
  const themeKey = 'hysilens.theme';
  const themeChoices = [['light', '浅色'], ['dark', '深色'], ['system', '跟随系统']];
  const systemTheme = window.matchMedia('(prefers-color-scheme: dark)');
  const assetOrigin = 'https://appassets.androidplatform.net';
  let theme = readTheme();
  let nativeTheme = '';
  let themePort = null;
  const runNames = { study: '看图背诵', quiz: '随机抽考', mistakes: '错题复习', stars: '收藏复习' };
  const reviewNames = { mistakes: '错题', stars: '收藏' };
  const scopeNames = { all: '全部', core: '核心', revised: '新版专题', legacy: '新旧对照' };
  const categoryStyles = { '警告': 'c-warning', '禁止': 'c-prohibition', '指令': 'c-command', '提示': 'c-information' };
  const presets = {
    core: { level: '核心', topic: 'all' },
    all: { level: 'all', topic: 'all' },
    revised: { level: 'all', topic: 'revised' },
    legacy: { level: 'all', topic: 'legacy' }
  };
  const escapes = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  let bank;
  let progress;
  let appVersion;
  let catalogReady = false;
  let storageFailed = false;
  let storageIssue = '';
  let importing = false;
  let importStatus = { message: '', tone: '' };
  let entry = null;
  let backPending = false;
  let reviewList = 'mistakes';
  let bookJumped = false;
  let detailBookJump = null;

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (character) { return escapes[character]; });
  }

  function isThemeChoice(value) {
    return themeChoices.some(function (choice) { return choice[0] === value; });
  }

  function readTheme() {
    try {
      const saved = window.localStorage.getItem(themeKey);
      if (isThemeChoice(saved)) return saved;
    } catch (error) {
      // Follow the system when local storage is unavailable.
    }
    return 'system';
  }

  function applyTheme() {
    const resolved = theme === 'system' ? (nativeTheme || (systemTheme.matches ? 'dark' : 'light')) : theme;
    document.documentElement.dataset.theme = resolved;
    document.querySelector('meta[name="theme-color"]').content = resolved === 'dark' ? '#1d1d18' : '#f8f6ee';
    if (themePort) themePort.postMessage(resolved);
  }

  function syncThemeControls() {
    const button = $('theme-button');
    const name = themeChoices.find(function (choice) { return choice[0] === theme; })[1];
    button.dataset.appearance = theme;
    button.title = '切换外观 · ' + name;
    button.setAttribute('aria-label', '切换外观，当前' + name);
    view.querySelectorAll('input[name="appearance"]').forEach(function (option) {
      option.checked = option.value === theme;
    });
  }

  function updateNativeTheme(value) {
    if (value !== 'light' && value !== 'dark') return;
    nativeTheme = value;
    applyTheme();
  }

  function connectNativeTheme(event) {
    if (window.location.origin !== assetOrigin || event.data !== 'hysilens-appearance' || event.ports.length !== 1) return;
    if (themePort) themePort.close();
    themePort = event.ports[0];
    themePort.onmessage = function (message) { updateNativeTheme(message.data); };
  }

  function selectTheme(value) {
    if (!isThemeChoice(value)) return;
    theme = value;
    applyTheme();
    syncThemeControls();
    const notice = $('theme-notice');
    try {
      window.localStorage.setItem(themeKey, value);
      notice.hidden = true;
    } catch (error) {
      notice.hidden = false;
    }
  }

  function fetchJSON(path) {
    return fetch(path).then(function (response) {
      if (!response.ok) throw new Error('Reading local asset failed: ' + response.status);
      return response.json();
    });
  }

  async function loadBundledCatalog() {
    try {
      const response = await fetch('./study-bank.txt');
      if (!response.ok) return null;
      return library.parseHTML(await response.text(), '内置学习资料.html');
    } catch (error) {
      return null;
    }
  }

  function renderImportStatus() {
    const notice = $('import-notice');
    const settingsNotice = $('settings-import-notice');
    const activeNotice = settingsNotice || notice;
    notice.hidden = Boolean(settingsNotice) || !importStatus.message;
    activeNotice.hidden = !importStatus.message;
    activeNotice.textContent = importStatus.message;
    activeNotice.dataset.tone = importStatus.tone;
    document.querySelectorAll('[data-action="import"]').forEach(function (button) { button.disabled = importing; });
  }

  function setImportStatus(message, tone) {
    importStatus = { message: message, tone: tone };
    renderImportStatus();
  }

  function importPage() {
    return `<section class="import-panel" aria-labelledby="page-title">
      <span class="import-file-icon" aria-hidden="true"></span>
      <h2 id="page-title" tabindex="-1">导入学习资料</h2>
      <p>选择手机中保存的安全标志学习 HTML，导入后可离线练习。</p>
      <button id="import-button" class="primary wide" type="button" data-action="import">导入 HTML</button>
      <p class="import-file-types">支持 .html 和 .htm 文件</p>
      ${storageFailed ? '<button class="text-button" type="button" data-action="reload">重试读取本机资料</button>' : ''}
    </section>`;
  }

  function activateBank(candidate, restored) {
    bank = candidate;
    if (progress) {
      progress = engine.reconcileState(progress, bank);
    } else {
      progress = engine.createState();
      readProgress();
    }
    if (restored) {
      updateStorageNotice();
    } else {
      progress = engine.reduce(progress, { type: 'filters', filters: engine.normalizeFilters() });
      saveProgress();
    }
    const run = progress.run;
    if (restored && run && !engine.runComplete(run)) {
      visit(runHome(run), runTab(run), null, true, true);
      visit('run', runTab(run));
    } else {
      visit('catalog', 'catalog', null, true, true);
    }
  }

  async function importSelection() {
    const file = fileInput.files[0];
    fileInput.value = '';
    if (!file || importing) return;
    importing = true;
    setImportStatus('正在检查并导入资料…', 'pending');
    let candidate;
    try {
      candidate = await library.importFile(file);
      await library.replace(candidate);
    } catch (error) {
      importing = false;
      const message = error instanceof library.ImportError
        ? error.message
        : '无法保存资料到手机。请确认本机存储可用后重试。';
      setImportStatus('导入失败。' + message, 'error');
      return;
    }
    importing = false;
    activateBank(candidate, false);
    setImportStatus('已导入 ' + candidate.items.length + ' 项标志。', 'success');
  }

  function isReview(kind) {
    return Object.prototype.hasOwnProperty.call(reviewNames, kind);
  }

  function runHome(run) {
    return isReview(run.kind) ? run.kind : 'practice';
  }

  function runTab(run) {
    return isReview(run.kind) ? 'review' : 'practice';
  }

  function poolFor(kind) {
    return isReview(kind) ? engine.reviewIds(bank, progress, kind) : engine.practiceIds(bank, progress.practice.scopes);
  }

  function saveProgress() {
    if (storageIssue !== 'read') {
      try {
        window.localStorage.setItem(storageKey, JSON.stringify(progress));
        storageIssue = '';
      } catch (error) {
        storageIssue = 'write';
      }
    }
    updateStorageNotice();
  }

  function readProgress() {
    try {
      const raw = window.localStorage.getItem(storageKey);
      const legacy = raw === null ? window.localStorage.getItem(legacyStorageKey) : null;
      if (raw !== null || legacy !== null) progress = engine.restoreState(raw === null ? legacy : raw, bank);
      storageIssue = '';
      if (legacy !== null) saveProgress();
      return true;
    } catch (error) {
      storageIssue = 'read';
      return false;
    }
  }

  function updateStorageNotice() {
    $('storage-notice').hidden = storageIssue === '';
    const reading = storageIssue === 'read';
    $('storage-message').textContent = reading
      ? '本机记录无法读取，本次进度暂存在页面中。'
      : '本次进度尚未保存到手机。';
    $('retry-storage').textContent = reading ? '恢复本机记录' : '重试保存';
  }

  function commit(action) {
    const next = engine.reduce(progress, action);
    if (next === progress) return false;
    progress = next;
    saveProgress();
    return true;
  }

  function attemptLine(id) {
    const counts = progress.attempts[id] || { correct: 0, wrong: 0 };
    return `<p class="attempt-count">答对 ${counts.correct} 次 · 答错 ${counts.wrong} 次</p>`;
  }

  function latestCorrect(id) {
    const counts = progress.attempts[id];
    return Boolean(counts && counts.last === 'correct');
  }

  function catalogCard(item, list) {
    const reviewed = isReview(list);
    const status = reviewed && latestCorrect(item.id) ? '已答对'
      : (!reviewed && progress.marks[item.id] === 'known' ? '已掌握' : (!reviewed && progress.mistakes[item.id] ? '待复习' : ''));
    return `<article class="sign-tile"><button id="card-${item.id}" type="button" class="sign-card" data-open-item="${item.id}">
      <span class="card-image"><img src="${esc(item.images[0])}" alt="" loading="lazy" decoding="async"></span>
      <span class="card-copy">
        <span class="card-meta"><span class="category ${categoryStyles[item.category]}">${esc(item.category)}</span><span>${item.id}</span></span>
        <span class="card-name">${esc(item.name)}</span>
        ${status ? `<span class="card-mark ${status === '待复习' ? 'wrong' : 'known'}">${status}</span>` : ''}
      </span>
    </button></article>`;
  }

  function editionName(item) {
    return item.id[0] === 'G' ? '2025 年版' : '2013 年版';
  }

  function editionLabel(item) {
    return `<span class="comparison-edition">${editionName(item)}</span>
      <span class="comparison-source">${esc(item.source)} · ${item.id}</span>`;
  }

  function comparisonCard(group) {
    return `<article class="comparison-group"><div class="comparison-versions">${group.map(function (id) {
      const item = bank.byId[id];
      return `<div class="comparison-preview"><button id="card-${id}" type="button" data-open-item="${id}">
        ${editionLabel(item)}
        <span class="card-image"><img src="${esc(item.images[0])}" alt="" loading="lazy" decoding="async"></span>
        <strong class="card-name">${esc(item.name)}</strong>
        ${item.images.length > 1 ? '<span class="comparison-source">' + item.images.length + ' 张图</span>' : ''}
      </button></div>`;
    }).join('')}</div></article>`;
  }

  function catalog() {
    return `<section aria-labelledby="page-title">
      <div class="catalog-heading">
        <div class="overview">
          <h2 class="eyebrow" id="page-title" tabindex="-1">图册</h2>
          <p class="overview-progress"><strong id="known-count"></strong> <span>/ ${bank.items.length} 已掌握</span></p>
        </div>
        <button class="overview-review" data-review-list="mistakes" type="button" aria-label="查看错题"><span id="wrong-count"></span><span>错题 ›</span></button>
      </div>
      <div class="search-row">
        <label class="search"><span class="search-mark" aria-hidden="true"></span><input id="sign-search" type="search" maxlength="100" autocomplete="off" placeholder="搜索名称、编号或关键词" aria-label="搜索标志" value="${esc(progress.filters.query)}"></label>
        <button type="button" id="filter-button" class="outline-button" data-overlay="filters"><span class="filter-mark" aria-hidden="true"></span>筛选<span id="active-filter-count" class="filter-count" hidden></span></button>
      </div>
      <div class="chips" aria-label="常用范围">
        <button type="button" data-preset="core">核心</button>
        <button type="button" data-preset="all">全部</button>
        <button type="button" data-preset="revised">新版专题</button>
        <button type="button" data-preset="legacy">新旧对照</button>
      </div>
      <div class="result-heading"><p id="result-count" role="status"></p></div>
      <div id="catalog-items"></div>
    </section>`;
  }

  function updateCatalog() {
    const filters = progress.filters;
    const comparing = filters.topic === 'legacy';
    const list = comparing ? engine.comparisonGroups(bank, filters, progress.marks) : engine.filterItems(bank.items, filters, progress.marks);
    const activePreset = Object.keys(presets).find(function (name) {
      return presets[name].level === filters.level && presets[name].topic === filters.topic;
    });
    view.querySelectorAll('[data-preset]').forEach(function (button) {
      button.setAttribute('aria-pressed', String(button.dataset.preset === activePreset));
    });
    const supplementary = Number(filters.category !== 'all') + Number(filters.source !== 'all') +
      Number(filters.unlearned) + Number(!activePreset);
    $('active-filter-count').hidden = supplementary === 0;
    $('active-filter-count').textContent = supplementary;
    const count = bank.items.filter(function (item) { return progress.marks[item.id] === 'known'; }).length;
    $('known-count').textContent = count;
    $('wrong-count').textContent = poolFor('mistakes').length;
    $('result-count').textContent = '当前范围 · ' + list.length + (comparing ? ' 组' : ' 项');
    const empty = comparing ? '没有符合条件的对照图样。' : '没有符合条件的标志。';
    const cards = comparing ? list.map(comparisonCard) : list.map(catalogCard);
    $('catalog-items').innerHTML = cards.length
      ? '<div class="' + (comparing ? 'comparison-list' : 'cards') + '">' + cards.join('') + '</div>'
      : '<p class="empty">' + empty + '<button class="text-button" type="button" data-action="reset-filters">清除筛选</button></p>';
  }

  function selectField(id, label, selected, options) {
    return `<div class="field"><label for="${id}">${label}</label><select id="${id}">${options.map(function (option) {
      return `<option value="${option[0]}" ${option[0] === selected ? 'selected' : ''}>${option[1]}</option>`;
    }).join('')}</select></div>`;
  }

  function filterPanel() {
    const filters = progress.filters;
    return `<div class="filter-fields">
      ${selectField('filter-level', '复习范围', filters.level, [
        ['核心', '核心速记'], ['重点', '重点掌握'], ['扩展', '扩展认识'], ['对照', '对照分层'], ['all', '全部范围']
      ])}
      ${selectField('filter-category', '类别', filters.category, [
        ['all', '全部类别'], ['警告', '警告'], ['禁止', '禁止'], ['指令', '指令'], ['提示', '提示']
      ])}
      ${selectField('filter-source', '来源', filters.source, [
        ['all', '全部来源'], ['G', 'GB 2894—2025'], ['E', 'GB/T 29481—2013'], ['F', '检修标示牌']
      ])}
      ${selectField('filter-topic', '专题', filters.topic, [
        ['all', '全部专题'], ['revised', '新增及修订'], ['new', '新增图样'], ['graphic', '图样修改'],
        ['name', '名称变更'], ['legacy', '新旧图样对照']
      ])}
      <label class="check-field"><input id="filter-unlearned" type="checkbox" ${filters.unlearned ? 'checked' : ''}>仅看未掌握</label>
    </div><button class="primary wide" type="button" data-action="apply-filters">应用筛选</button>`;
  }

  function pictures(item, question, compare) {
    return `<div class="pictures${item.images.length > 1 ? ' multi-picture' : ''}">
      ${item.images.map(function (path, index) {
        const version = compare ? editionName(item) + ' ' : '';
        const alt = question ? '题面图样 ' + (index + 1) : version + item.name + '图样 ' + (index + 1);
        const image = `<img src="${esc(path)}" alt="${esc(alt)}" decoding="async">`;
        if (question) return '<div class="picture">' + image + '</div>';
        return `<button id="zoom-${item.id}-${index}" class="picture zoom-button" type="button" data-overlay="image" data-id="${item.id}" data-image-index="${index}"
          aria-label="放大${esc(alt)}">${image}<span aria-hidden="true">放大</span></button>`;
      }).join('')}
    </div>`;
  }

  function detailPictures(item) {
    const versions = engine.comparisonVersions(bank, item.id);
    if (!versions.length) return pictures(item, false);

    return `<section class="comparison-detail" aria-labelledby="comparison-title">
      <h3 id="comparison-title">新旧图样对照</h3>
      <div class="comparison-versions">${versions.map(function (id) {
        const version = bank.byId[id];
        const current = item.id === id;
        return `<article class="comparison-version${current ? ' is-current' : ''}">
          <div class="comparison-copy">${editionLabel(version)}<strong class="card-name">${esc(version.name)}</strong></div>
          ${pictures(version, false, true)}
          ${current ? '<p class="comparison-current">正在查看</p>'
            : `<button id="version-${id}" type="button" class="text-button comparison-switch" data-compare-version="${id}"
                aria-label="切换此版，${editionName(version)} ${esc(version.name)}">切换此版 <span aria-hidden="true">›</span></button>`}
        </article>`;
      }).join('')}</div>
    </section>`;
  }

  function signInformation(item) {
    return `<div class="sign-information">
      <div class="sign-tags"><span class="category ${categoryStyles[item.category]}">${esc(item.category)}</span>
        <span class="tag">${esc(item.priority)}</span>${item.flags.map(function (flag) {
          return '<span class="tag">' + esc(flag) + '</span>';
        }).join('')}${item.id[0] === 'F' ? '<span class="tag">学习示意</span>' : ''}</div>
      <dl class="meaning"><div><dt>作用</dt><dd>${esc(item.purpose)}</dd></div><div><dt>设置位置</dt><dd>${esc(item.place)}</dd></div></dl>
      <section class="oral"><h3>口述答案</h3><p>${esc(item.oral)}</p></section>
      <div class="reference"><strong>出处</strong><p>${esc(item.ref || item.source)}</p>
        ${item.basis ? '<p>' + esc(item.basis) + '</p>' : ''}
        ${item.note ? '<p>' + esc(item.note) + '</p>' : ''}</div>
    </div>`;
  }

  function relatedSigns(item) {
    const ids = engine.relatedSignIds(bank, item.id);
    if (!ids.length) return '';
    const title = ids.every(function (id) { return id[0] === 'F'; }) ? '相关检修示意' : '相关标志';
    const links = ids.map(function (id) {
      const other = bank.byId[id];
      const example = id[0] === 'F' ? '学习示意 · ' : '';
      return `<button class="related" id="related-${id}" type="button" data-open-item="${id}">
        <img src="${esc(other.images[0])}" alt="" loading="lazy">
        <span><strong>${esc(other.name)}</strong><small>${example}${esc(other.source)} · ${id}</small></span><span aria-hidden="true">›</span>
      </button>`;
    });
    return `<section class="related-section"><h3>${title}</h3>${links.join('')}</section>`;
  }

  function detail(item) {
    return `<section aria-labelledby="page-title">
      <header class="section-heading"><p class="caption">${item.id}</p><h2 id="page-title" tabindex="-1">${esc(item.name)}</h2>
        ${attemptLine(item.id)}</header>
      <div class="detail-card">${detailPictures(item)}${signInformation(item)}</div>
      ${relatedSigns(item)}
    </section>`;
  }

  function detailActions(item) {
    const starred = progress.stars[item.id] === true;
    const mastered = progress.marks[item.id] === 'known';
    const ids = entry.detailIds;
    const index = entry.detailIndex;
    return `<div class="detail-actions${ids ? '' : ' detail-actions-single'}" role="group" aria-label="详情操作">
      ${ids ? `<button class="dock-button" type="button" data-action="navigate-detail" data-cursor="${index - 1}" ${index === 0 ? 'disabled' : ''}>
          <span class="direction-icon icon-back" aria-hidden="true"></span>上一题</button>
        <button class="dock-button dock-book" id="open-detail-book" type="button" data-overlay="detail-book" aria-haspopup="dialog">
          <span class="dock-icon question-list-icon" aria-hidden="true"></span>题表</button>
        <button class="dock-button" type="button" data-action="navigate-detail" data-cursor="${index + 1}" ${index === ids.length - 1 ? 'disabled' : ''}>
          <span class="direction-icon icon-next" aria-hidden="true"></span>下一题</button>` : ''}
      <button class="dock-button" type="button" id="detail-favorite" data-action="star" aria-label="收藏" aria-pressed="${starred}">
        <span class="dock-icon favorite-icon" aria-hidden="true">${starred ? '★' : '☆'}</span>${starred ? '已收藏' : '收藏'}</button>
      <button class="dock-button" type="button" id="toggle-known" data-action="mark" aria-label="标记已掌握" aria-pressed="${mastered}">
        <span class="dock-icon mastered-icon" aria-hidden="true"></span>${mastered ? '已掌握' : '标记掌握'}</button>
    </div>`;
  }

  function continueButton(list) {
    const run = progress.run;
    if (!run || (list && list !== run.kind)) return '';
    const complete = engine.runComplete(run);
    const status = complete ? '已答完 ' + run.queue.length + ' 题' : '进行到第 ' + (run.cursor + 1) + ' / ' + run.queue.length + ' 题';
    return `<section class="resume-card">
      <div><h3>${runNames[run.kind]}</h3><p>${status}</p></div>
      <button type="button" class="primary" data-action="resume">${complete ? '查看上轮结果' : '继续练习'}</button>
    </section>`;
  }

  function practice() {
    const count = poolFor('study').length;
    const disabled = count ? '' : 'disabled';
    const scope = progress.practice.scopes.map(function (name) { return scopeNames[name]; }).join('、');
    return `<section aria-labelledby="page-title">
      <header class="section-heading"><h2 id="page-title" tabindex="-1">练习</h2></header>
      ${continueButton()}
      <div class="scope-panel"><div><h3>${scope}</h3><p>${count ? '可练 ' + count + ' 题' : '所选范围没有题目'}</p></div>
        <button id="choose-scope" class="outline-button" type="button" data-overlay="scope" aria-haspopup="dialog">选择题库</button></div>
      <div class="practice-grid">
        <button class="mode-button" type="button" id="start-study" data-action="run-options" data-kind="study" aria-label="看图背诵" aria-haspopup="dialog" ${disabled}>
          <span class="mode-symbol study-symbol" aria-hidden="true"></span><span><strong>看图背诵</strong><small>可选顺序或随机背诵</small></span><span aria-hidden="true">›</span>
        </button>
        <button class="mode-button quiz-mode" type="button" id="start-quiz" data-action="run-options" data-kind="quiz" aria-label="随机抽考" aria-haspopup="dialog" ${disabled}>
          <span class="mode-symbol quiz-symbol" aria-hidden="true"></span><span><strong>随机抽考</strong><small>自己选抽几题</small></span><span aria-hidden="true">›</span>
        </button>
      </div>
    </section>`;
  }

  function review(list) {
    const ids = poolFor(list);
    const cleared = progress.cleared[list];
    const correct = ids.filter(latestCorrect).length;
    const empty = list === 'mistakes' ? '暂无错题。答错的题会自动出现在这里。' : '暂无收藏。打开标志详情即可收藏。';
    const segments = Object.keys(reviewNames).map(function (name) {
      return `<button id="review-${name}" type="button" data-review-list="${name}" aria-pressed="${name === list}">${reviewNames[name]}</button>`;
    }).join('');
    return `<section aria-labelledby="page-title">
      <header class="section-heading"><h2 id="page-title" tabindex="-1">复习</h2></header>
      <div class="review-segments" role="group" aria-label="复习列表">${segments}</div>
      ${continueButton(list)}
      ${ids.length ? `<div class="review-overview"><p>${ids.length} 项${correct ? ' · ' + correct + ' 项已答对' : ''}</p>
        <div class="review-actions">
          <button id="start-review" class="primary" type="button" data-action="run-options" data-kind="${list}" aria-haspopup="dialog">开始复习</button>
          <button id="clear-correct" class="outline-button" type="button" data-action="clear-correct" ${correct ? '' : 'disabled'}>清除已答对</button>
        </div></div>` : ''}
      ${cleared.length ? `<div class="review-undo"><p role="status">已移出 ${cleared.length} 项</p><button class="quiet-button" type="button" data-action="undo-clear">撤销</button></div>` : ''}
      ${ids.length ? `<div class="cards">${ids.map(function (id) { return catalogCard(bank.byId[id], list); }).join('')}</div>`
        : `<div class="empty">${empty}<button class="text-button" type="button" data-nav="${list === 'mistakes' ? 'practice' : 'catalog'}">${list === 'mistakes' ? '去练习' : '去图册'}</button></div>`}
    </section>`;
  }

  function result(run) {
    const correct = run.queue.filter(function (id) { return run.answers[id] === 'correct'; }).length;
    return `<section aria-labelledby="page-title">
      <header class="section-heading"><p class="caption">${runNames[run.kind]}</p><h2 id="page-title" tabindex="-1">本轮结果</h2></header>
      <div class="result-panel">
        <div><div class="score"><strong>${correct}</strong><span> / ${run.queue.length}</span></div><p>自评答对</p></div>
        <button class="outline-button" type="button" id="open-book" data-overlay="book" aria-haspopup="dialog">题本</button>
      </div>
      <ul class="result-list">${run.queue.map(function (id, cursor) {
        const item = bank.byId[id];
        const ok = run.answers[id] === 'correct';
        return `<li><button type="button" class="result-item" data-action="navigate-question" data-token="${run.token}" data-cursor="${cursor}"><span>${esc(item.name)}</span>
          <span class="${ok ? 'known' : 'wrong'}">${ok ? '答对' : '答错'}</span></button></li>`;
      }).join('')}</ul>
      <div class="action-row">
        <button class="outline-button" type="button" data-action="repeat" ${isReview(run.kind) && !poolFor(run.kind).length ? 'disabled' : ''}>再练一轮</button>
        ${poolFor('mistakes').length ? '<button class="primary" type="button" data-action="run-options" data-kind="mistakes" aria-haspopup="dialog">复习错题</button>' : ''}
      </div>
    </section>`;
  }

  function exercise(run) {
    const item = bank.byId[engine.currentId(run)];
    const answer = run.answers[item.id];
    const grade = answer === 'correct' ? '<p class="grade-note known">本题答对</p>'
      : (answer === 'wrong' ? '<p class="grade-note wrong">本题答错</p>' : '');
    return `<section class="exercise" aria-labelledby="page-title">
      <header class="section-heading exercise-heading">
        <h2 id="page-title" tabindex="-1">${runNames[run.kind]}</h2>
        <p id="run-progress-label">第 ${run.cursor + 1} / ${run.queue.length} 题</p>
      </header>
      <progress value="${engine.answeredCount(run)}" max="${run.queue.length}" aria-label="已答题数"></progress>
      <div class="question-card">
        ${answer ? `<div class="answer" id="revealed-answer"><div class="answer-heading">
          <h3 id="answer-title" tabindex="-1">${esc(item.name)}</h3>
          <button class="text-button exercise-detail" type="button" id="exercise-detail" data-open-item="${item.id}">查看详情</button>
          </div>${attemptLine(item.id)}${grade}
          ${detailPictures(item)}${signInformation(item)}${relatedSigns(item)}</div>`
          : pictures(item, true) + '<p class="question-prompt">请口述标志的名称、类别、作用和常见设置位置。</p>'}
      </div>
    </section>`;
  }

  function exerciseActions(run) {
    const id = engine.currentId(run);
    const answer = run.answers[id];
    const runData = `data-token="${run.token}" data-id="${id}"`;
    let answers = '';
    if (!answer) {
      answers = `<button class="primary" id="reveal-answer" type="button" data-action="reveal" ${runData}>显示答案</button>`;
    } else if (answer === 'revealed') {
      answers = `<button class="outline-button" type="button" id="grade-wrong" data-action="grade" data-result="wrong" ${runData}>答错</button>
        <button class="primary" type="button" id="grade-correct" data-action="grade" data-result="correct" ${runData}>答对</button>`;
    } else if (engine.runComplete(run)) {
      answers = '<button class="outline-button" type="button" data-action="return-result">返回结果</button>';
    }
    return `<div class="exercise-actions">
      <nav class="question-tools" aria-label="题目导航">
        <button class="dock-button" type="button" aria-label="上一题" data-action="navigate-question" data-token="${run.token}"
          data-cursor="${run.cursor - 1}" ${run.cursor === 0 ? 'disabled' : ''}><span class="direction-icon icon-back" aria-hidden="true"></span></button>
        <button class="dock-button dock-book" id="open-book" type="button" data-overlay="book" aria-haspopup="dialog">题本</button>
        <button class="dock-button" type="button" aria-label="下一题" data-action="navigate-question" data-token="${run.token}"
          data-cursor="${run.cursor + 1}" ${run.cursor === run.queue.length - 1 ? 'disabled' : ''}><span class="direction-icon icon-next" aria-hidden="true"></span></button>
      </nav>
      ${answers ? '<div class="answer-actions">' + answers + '</div>' : ''}
    </div>`;
  }

  function settings() {
    const choices = themeChoices.map(function (choice) {
      return `<label><input type="radio" name="appearance" value="${choice[0]}"${choice[0] === theme ? ' checked' : ''}>
        <span class="theme-choice" data-appearance="${choice[0]}"><span class="appearance-icon" aria-hidden="true"></span>${choice[1]}</span>
      </label>`;
    }).join('');
    const libraryInfo = bank ? `<p>${esc(bank.fileName)}</p><small>${bank.items.length} 项标志</small>` : '<p>尚未导入</p>';
    return `<section aria-labelledby="page-title">
      <header class="section-heading"><h2 id="page-title" tabindex="-1">设置</h2></header>
      <div class="settings-grid">
        <div class="settings-card">
          <fieldset class="appearance-setting">
            <legend>外观</legend>
            <div class="theme-choices">${choices}</div>
          </fieldset>
        </div>
        <section class="settings-card settings-library" aria-labelledby="settings-library-title">
          <div class="current-library"><h3 id="settings-library-title">当前资料</h3>${libraryInfo}</div>
          <p id="settings-import-notice" class="notice" role="status" hidden></p>
          <button id="replace-import-button" class="outline-button wide" type="button" data-action="import">导入 HTML</button>
        </section>
        <div class="settings-card settings-about">
          <a class="about-link" href="https://nightingalewk.cn/">
            <span class="about-link-icon" aria-hidden="true">N</span>
            <span><span class="about-link-caption">作者</span> <strong>NightingaleWK</strong></span>
            <span class="external-arrow" aria-hidden="true">↗</span>
          </a>
          <a class="about-link" href="https://github.com/NightingaleWK/hysilens">
            <span class="about-link-icon" aria-hidden="true">&lt;/&gt;</span>
            <span><span class="about-link-caption">开源项目</span> <strong>GitHub · NightingaleWK/hysilens</strong></span>
            <span class="external-arrow" aria-hidden="true">↗</span>
          </a>
          ${appVersion ? '<p class="version-info">应用 v' + esc(appVersion) + '</p>' : ''}
        </div>
      </div>
    </section>`;
  }

  function scopePanel() {
    const selected = progress.practice.scopes;
    return `<div class="scope-options" role="group" aria-label="题库范围">
      ${Object.keys(scopeNames).map(function (scope) {
        return `<label class="scope-choice"><input type="checkbox" name="practice-scope" value="${scope}" ${selected.indexOf(scope) !== -1 ? 'checked' : ''}>
          <span>${scopeNames[scope]}</span></label>`;
      }).join('')}
    </div>
    <p class="sheet-note" id="scope-preview" role="status"></p>
    <button id="apply-scope" class="primary wide" type="button" data-action="apply-scope">确定</button>`;
  }

  function quizOptions(available) {
    const count = engine.quizCount(progress.practice.quizCount, available);
    const presets = [5, 10, 20].filter(function (size) { return size < available; }).map(function (size) {
      return `<button class="outline-button" type="button" data-action="quiz-preset" data-count="${size}">${size} 题</button>`;
    }).join('');
    return `<div class="quiz-options">
      <div class="field quiz-count-field"><label for="quiz-count">抽考题数</label>
        <input id="quiz-count" type="number" inputmode="numeric" min="1" max="${available}" value="${count}" step="1" aria-describedby="quiz-limit"></div>
      <p class="sheet-note" id="quiz-limit">最多可抽 ${available} 题</p>
      <div class="quiz-presets" role="group" aria-label="常用题数">
        ${presets}<button class="outline-button" type="button" data-action="quiz-preset" data-count="${available}">全部</button>
      </div>
      <button id="confirm-quiz" class="primary wide" type="button" data-action="request-start" data-kind="quiz" data-order="random">开始抽考</button>
    </div>`;
  }

  function runOptions(kind) {
    const available = poolFor(kind).length;
    if (!available) return '<p class="empty">这里还没有题目。</p>';
    if (kind === 'quiz') return quizOptions(available);
    const verb = kind === 'study' ? '背诵' : '复习';
    return `<p class="sheet-note">共 ${available} 题</p>
      <div class="session-options">
        <button class="primary wide" type="button" data-action="request-start" data-kind="${kind}" data-order="sequential">顺序${verb}</button>
        <button class="outline-button wide" type="button" data-action="request-start" data-kind="${kind}" data-order="random">随机${verb}</button>
      </div>`;
  }

  function bookPanel(run) {
    return `<p class="book-progress">已答 ${engine.answeredCount(run)} / ${run.queue.length} 题</p>
      <div class="book-grid" id="book-grid" role="group" aria-label="题号和作答状态">
        ${run.queue.map(function (id, index) {
          const answer = run.answers[id];
          const status = answer === 'correct' ? '答对' : (answer === 'wrong' ? '答错' : '未答');
          return `<button class="book-cell" type="button" id="book-question-${index}" data-action="book-question" data-token="${run.token}" data-cursor="${index}"
            ${index === run.cursor ? 'aria-current="step"' : ''} aria-label="第 ${index + 1} 题，${status}">
            <strong>${index + 1}</strong><small class="${answer === 'correct' ? 'known' : (answer === 'wrong' ? 'wrong' : '')}">${status}</small>
          </button>`;
        }).join('')}
      </div>`;
  }

  function detailBook(item) {
    return `<div class="detail-book-list" id="detail-book-list" role="group" aria-label="当前列表">
      ${item.detailIds.map(function (id, index) {
        const sign = bank.byId[id];
        return `<button class="detail-book-row" id="detail-book-${index}" type="button" data-action="detail-book-item"
          data-cursor="${index}" ${index === item.detailIndex ? 'aria-current="step"' : ''}>
          <span aria-hidden="true">${index + 1}</span><strong>${esc(sign.name)}</strong><small>${id}</small>
        </button>`;
      }).join('')}
    </div>`;
  }

  function renderActions() {
    let content = '';
    if (entry.page === 'detail') content = detailActions(bank.byId[entry.id]);
    else if (entry.page === 'run') content = exerciseActions(progress.run);
    $('action-dock').hidden = !content;
    $('page-actions').innerHTML = content;
  }

  function renderPage() {
    if (!catalogReady) return;
    switch (entry.page) {
      case 'settings': view.innerHTML = settings(); break;
      case 'practice': view.innerHTML = practice(); break;
      case 'mistakes':
      case 'stars':
        reviewList = entry.page;
        view.innerHTML = review(reviewList);
        break;
      case 'detail': view.innerHTML = detail(bank.byId[entry.id]); break;
      case 'run': view.innerHTML = exercise(progress.run); break;
      case 'result': view.innerHTML = result(progress.run); break;
      default:
        view.innerHTML = bank ? catalog() : importPage();
        if (bank) updateCatalog();
    }
    const secondary = entry.page === 'detail' || entry.page === 'run' || entry.page === 'result';
    const tabs = $('tab-bar');
    tabs.hidden = secondary;
    $('app-header').classList.toggle('subpage', secondary);
    $('page-back').hidden = !secondary;
    $('nav-practice').disabled = !bank;
    $('nav-review').disabled = !bank;
    tabs.querySelectorAll('[data-nav]').forEach(function (tab) {
      if (tab.dataset.nav === entry.tab) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
    renderActions();
  }

  function dialogInfo(item) {
    switch (item.overlay) {
      case 'filters': return { title: '筛选', content: filterPanel() };
      case 'scope': return { title: '选择题库', content: scopePanel() };
      case 'run-options': return { title: runNames[item.kind], content: runOptions(item.kind) };
      case 'book': return { title: '题本', content: bookPanel(progress.run) };
      case 'detail-book': return { title: '题表', content: detailBook(item) };
      case 'restart':
        return { title: '开始新一轮？', content: `<p>开始新一轮会替换当前练习进度。</p>
          <div class="action-row"><button class="outline-button" type="button" data-action="back">取消</button>
          <button class="primary" type="button" data-action="confirm-start">开始新一轮</button></div>` };
      case 'image': {
        const sign = bank.byId[item.imageId];
        return { title: sign.name, content: `<p class="zoom-source">${esc(sign.source)} · ${sign.id}</p>
          <img class="enlarged" src="${esc(sign.images[item.imageIndex])}" alt="${esc(sign.name)} 图样">` };
      }
    }
  }

  function showDialog() {
    const information = dialogInfo(entry);
    const dialog = $('dialog');
    dialog.innerHTML = `<header class="dialog-heading"><h2 id="dialog-title">${esc(information.title)}</h2>
      <button class="quiet-button" type="button" data-action="back">关闭</button></header>${information.content}`;
    dialog.classList.toggle('book-dialog', entry.overlay === 'book' || entry.overlay === 'detail-book');
    $('overlay').hidden = false;
    document.body.classList.add('dialog-open');
    dialog.scrollTop = 0;
    dialog.focus({ preventScroll: true });
    $('shell').setAttribute('aria-hidden', 'true');
    if (entry.overlay === 'scope') updateScopePanel();
    if (entry.overlay === 'book') {
      const run = progress.run;
      const grid = $('book-grid');
      const index = run.bookAnchor === null ? run.cursor : run.bookAnchor;
      grid.scrollTop = $('book-question-' + index).offsetTop;
      grid.dataset.openedAt = grid.scrollTop;
    } else if (entry.overlay === 'detail-book') {
      const list = $('detail-book-list');
      const current = $('detail-book-' + entry.detailIndex);
      list.scrollTop = current.offsetTop;
    }
  }

  function hideDialog() {
    $('shell').removeAttribute('aria-hidden');
    document.body.classList.remove('dialog-open');
    $('overlay').hidden = true;
    $('dialog').textContent = '';
  }

  function restorePosition(position, focus) {
    const scheduledEntry = entry;
    window.requestAnimationFrame(function () {
      if (entry !== scheduledEntry) return;
      const target = focus && ($(focus) || $('page-title'));
      if (target) target.focus({ preventScroll: true });
      main.scrollTop = position;
    });
  }

  function refresh(focus, position) {
    const currentPosition = position === undefined ? main.scrollTop : position;
    const focused = focus || document.activeElement.id;
    renderPage();
    renderImportStatus();
    restorePosition(currentPosition, focused);
  }

  function applyEntry(next, refreshPage) {
    const samePage = entry && entry.page === next.page && entry.id === next.id && entry.tab === next.tab;
    const hadDialog = entry && entry.overlay;
    entry = next;
    if (!samePage || refreshPage) renderPage();
    if (next.overlay) showDialog();
    else {
      if (hadDialog) hideDialog();
      restorePosition(next.scroll || 0, next.focus);
    }
    renderImportStatus();
  }

  function rememberPage() {
    if (!entry || entry.overlay) return;
    const saved = Object.assign({}, entry, { scroll: main.scrollTop, focus: document.activeElement.id || null });
    window.history.replaceState(saved, '');
    entry = saved;
  }

  function visit(page, tab, id, replace, refreshPage, detailContext) {
    rememberPage();
    const depth = entry ? entry.depth + (replace ? 0 : 1) : 0;
    const next = Object.assign({
      hysilens: true, page: page, tab: tab, id: id || null, depth: depth, scroll: 0, focus: 'page-title'
    }, detailContext);
    if (page === 'run' || page === 'result') {
      next.runToken = progress.run.token;
      if (page === 'run' && entry && entry.page === 'result' && entry.runToken === next.runToken &&
          (!replace || entry.overlay === 'book')) next.fromResult = true;
    }
    window.history[replace ? 'replaceState' : 'pushState'](next, '');
    applyEntry(next, refreshPage);
  }

  function openDetail(id) {
    const fromList = entry.page === 'catalog' || isReview(entry.page);
    const ids = fromList ? Array.from(view.querySelectorAll('[data-open-item]'), function (button) {
      return button.dataset.openItem;
    }) : null;
    const context = ids ? { detailIds: ids, detailIndex: ids.indexOf(id) } : null;
    visit('detail', entry.tab, id, false, false, context);
  }

  function switchVersion(id) {
    const ids = entry.detailIds;
    const index = ids ? ids.indexOf(id) : -1;
    const context = ids ? { detailIds: ids, detailIndex: index === -1 ? entry.detailIndex : index } : null;
    visit('detail', entry.tab, id, entry.page === 'detail', false, context);
  }

  function navigateDetail(index, fromBook) {
    const ids = entry.detailIds;
    if (!ids || !bank.byId[ids[index]]) return;
    if (fromBook) {
      detailBookJump = index;
      back();
    } else {
      visit('detail', entry.tab, ids[index], true, false, { detailIds: ids, detailIndex: index });
    }
  }

  function overlay(kind, values, replace) {
    rememberPage();
    const next = Object.assign({}, entry, values, { overlay: kind, depth: entry.depth + (replace ? 0 : 1) });
    window.history[replace ? 'replaceState' : 'pushState'](next, '');
    applyEntry(next);
  }

  function back() {
    if (!entry) return false;
    if (entry.depth) {
      if (!backPending) {
        backPending = true;
        window.history.back();
      }
      return true;
    }
    if (entry.page !== 'catalog') {
      visit('catalog', 'catalog', null, true);
      return true;
    }
    return false;
  }

  function applyFilters(changes) {
    const filters = Object.assign({}, progress.filters, changes);
    commit({ type: 'filters', filters: filters });
    updateCatalog();
  }

  function checkedScopes() {
    return Array.from(document.querySelectorAll('input[name="practice-scope"]:checked')).map(function (input) {
      return input.value;
    });
  }

  function updateScopePanel() {
    const scopes = checkedScopes();
    const count = engine.practiceIds(bank, scopes).length;
    $('scope-preview').textContent = scopes.length ? '可练 ' + count + ' 题' : '请选择至少一项。';
    $('apply-scope').disabled = !scopes.length;
  }

  function changeScope(input) {
    if (input.checked) {
      document.querySelectorAll('input[name="practice-scope"]').forEach(function (choice) {
        if (choice !== input && (input.value === 'all' || choice.value === 'all')) choice.checked = false;
      });
    }
    updateScopePanel();
  }

  function updateQuizCount() {
    const field = $('quiz-count');
    $('confirm-quiz').disabled = !field.validity.valid || !Number.isSafeInteger(field.valueAsNumber);
    $('quiz-limit').textContent = $('confirm-quiz').disabled ? '请输入 1 到 ' + field.max + ' 的整数。' : '最多可抽 ' + field.max + ' 题';
  }

  function showReview(list) {
    if (entry.page !== list) visit(list, 'review', null, isReview(entry.page));
  }

  function startRun(kind, order, count, pool, replace) {
    const run = engine.createRun(kind, pool || poolFor(kind), { order: order, count: count });
    if (!run) return;
    if (kind === 'quiz') {
      const practice = Object.assign({}, progress.practice, { quizCount: run.queue.length });
      progress = engine.reduce(progress, { type: 'practice', practice: practice });
    }
    if (isReview(kind)) reviewList = kind;
    commit({ type: 'start', run: run });
    visit('run', runTab(run), null, replace, true);
  }

  function requestRun(kind, order) {
    const count = kind === 'quiz' ? $('quiz-count').valueAsNumber : undefined;
    if (kind === 'quiz' && $('confirm-quiz').disabled) return;
    if (progress.run && !engine.runComplete(progress.run)) {
      overlay('restart', { kind: kind, order: order, count: count }, true);
    } else {
      startRun(kind, order, count, null, true);
    }
  }

  function navigateQuestion(button, fromBook) {
    const run = progress.run;
    const cursor = Number(button.dataset.cursor);
    const token = Number(button.dataset.token);
    if (token !== run.token || !run.queue[cursor]) return;
    const moved = commit({ type: 'navigate', token: token, cursor: cursor, rememberBook: fromBook });
    if (entry.page === 'result') {
      visit('run', entry.tab, null, fromBook);
    } else if (fromBook) {
      bookJumped = moved;
      back();
    } else if (moved) {
      refresh('page-title', 0);
    }
  }

  function rememberBookPosition(token) {
    const grid = $('book-grid');
    if (!grid || grid.scrollTop === Number(grid.dataset.openedAt)) return;
    const firstVisible = Array.from(grid.children).find(function (button) {
      return button.offsetTop + button.offsetHeight > grid.scrollTop;
    });
    if (firstVisible) commit({ type: 'book-anchor', token: token, index: Number(firstVisible.dataset.cursor) });
  }

  function retryStorage() {
    if (storageIssue === 'read' && !readProgress()) return;
    saveProgress();
    if (entry.page === 'run' || entry.page === 'result') {
      const run = progress.run;
      if (run) visit(engine.runComplete(run) ? 'result' : 'run', runTab(run), null, true, true);
      else visit(entry.tab === 'review' ? reviewList : entry.tab, entry.tab, null, true);
    } else refresh('page-title');
  }

  function action(button) {
    const data = button.dataset;
    switch (data.action) {
      case 'import': fileInput.click(); break;
      case 'back': back(); break;
      case 'theme': {
        const index = themeChoices.findIndex(function (choice) { return choice[0] === theme; });
        selectTheme(themeChoices[(index + 1) % themeChoices.length][0]);
        break;
      }
      case 'mark':
      case 'star':
        if (commit({ type: data.action === 'mark' ? 'toggle-known' : 'toggle-star', id: entry.id })) {
          renderActions();
          $(button.id).focus({ preventScroll: true });
        }
        break;
      case 'clear-correct':
      case 'undo-clear':
        if (commit({ type: data.action, list: entry.page })) refresh('review-' + entry.page);
        break;
      case 'apply-scope': {
        const scopes = checkedScopes();
        if (!scopes.length) break;
        commit({ type: 'practice', practice: Object.assign({}, progress.practice, { scopes: scopes }) });
        renderPage();
        back();
        break;
      }
      case 'run-options': overlay('run-options', { kind: data.kind }); break;
      case 'quiz-preset':
        $('quiz-count').value = data.count;
        updateQuizCount();
        break;
      case 'request-start': requestRun(data.kind, data.order); break;
      case 'confirm-start': startRun(entry.kind, entry.order, entry.count, null, true); break;
      case 'resume': {
        const run = progress.run;
        visit(engine.runComplete(run) ? 'result' : 'run', runTab(run));
        break;
      }
      case 'repeat': {
        const run = progress.run;
        startRun(run.kind, run.order, run.queue.length, isReview(run.kind) ? null : run.selection, true);
        break;
      }
      case 'navigate-question': navigateQuestion(button, false); break;
      case 'book-question': navigateQuestion(button, true); break;
      case 'navigate-detail': navigateDetail(Number(data.cursor), false); break;
      case 'detail-book-item': navigateDetail(Number(data.cursor), true); break;
      case 'return-result':
        if (entry.fromResult) back();
        else visit('result', entry.tab, null, true);
        break;
      case 'reveal':
        if (commit({ type: 'reveal', token: Number(data.token), id: data.id })) {
          renderPage();
          $('answer-title').focus();
        }
        break;
      case 'grade':
        if (commit({ type: 'grade', token: Number(data.token), ok: data.result === 'correct', id: data.id })) {
          if (engine.runComplete(progress.run)) visit('result', entry.tab, null, true);
          else refresh('page-title', 0);
        }
        break;
      case 'reset-filters':
        applyFilters({ level: 'all', topic: 'all', category: 'all', source: 'all', unlearned: false, query: '' });
        $('sign-search').value = '';
        $('sign-search').focus();
        break;
      case 'apply-filters':
        applyFilters({
          level: $('filter-level').value, category: $('filter-category').value, source: $('filter-source').value,
          topic: $('filter-topic').value, unlearned: $('filter-unlearned').checked
        });
        back();
        break;
      case 'retry-storage': retryStorage(); break;
      case 'reload': window.location.reload(); break;
    }
  }

  function click(event) {
    const button = event.target.closest('button');
    if (!button || button.disabled || backPending) return;
    if (entry && entry.overlay && !button.closest('#dialog')) return;
    if (['reload', 'import', 'back', 'theme'].indexOf(button.dataset.action) !== -1) {
      action(button);
      return;
    }
    if (button.dataset.nav) {
      const tab = button.dataset.nav;
      if (tab === 'review') showReview(reviewList);
      else if (entry.page !== tab) visit(tab, tab);
      return;
    }
    if (!bank) return;
    if (button.dataset.reviewList) {
      showReview(button.dataset.reviewList);
    } else if (button.dataset.compareVersion) {
      switchVersion(button.dataset.compareVersion);
    } else if (button.dataset.openItem) {
      openDetail(button.dataset.openItem);
    } else if (button.dataset.preset) {
      applyFilters(presets[button.dataset.preset]);
    } else if (button.dataset.overlay) {
      overlay(button.dataset.overlay, { imageId: button.dataset.id, imageIndex: Number(button.dataset.imageIndex) });
    } else action(button);
  }

  document.addEventListener('click', click);
  document.addEventListener('contextmenu', function (event) {
    if (event.target.closest('button, .picture, .enlarged, .theme-choices label, .scope-choice, .check-field')) {
      event.preventDefault();
    }
  });
  fileInput.addEventListener('change', importSelection);
  $('overlay').addEventListener('click', function (event) { if (event.target === $('overlay')) back(); });
  $('dialog').addEventListener('change', function (event) {
    if (event.target.name === 'practice-scope') changeScope(event.target);
  });
  $('dialog').addEventListener('input', function (event) {
    if (event.target.id === 'quiz-count') updateQuizCount();
  });
  view.addEventListener('input', function (event) {
    if (event.target.id === 'sign-search') applyFilters({ query: event.target.value });
  });
  view.addEventListener('change', function (event) {
    if (event.target.name === 'appearance') selectTheme(event.target.value);
  });
  document.addEventListener('keydown', function (event) {
    if (!entry || !entry.overlay) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      back();
    } else if (event.key === 'Tab') {
      const dialog = $('dialog');
      const nodes = dialog.querySelectorAll('button:not([disabled]), a[href], input:not([disabled]), select:not([disabled])');
      const current = document.activeElement;
      if ((event.shiftKey && (current === nodes[0] || current === dialog)) ||
          (!event.shiftKey && current === nodes[nodes.length - 1])) {
        event.preventDefault();
        (event.shiftKey ? nodes[nodes.length - 1] : nodes[0]).focus();
      }
    }
  });

  window.addEventListener('popstate', function (event) {
    backPending = false;
    const jumped = bookJumped;
    bookJumped = false;
    const detailIndex = detailBookJump;
    detailBookJump = null;
    if (entry && entry.overlay === 'book' && !jumped) rememberBookPosition(entry.runToken);
    if (event.state && event.state.hysilens) {
      const next = event.state;
      const image = next.overlay === 'image' && bank && bank.byId[next.imageId];
      const missingImage = next.overlay === 'image' && (!image || !image.images[next.imageIndex]);
      const run = progress && progress.run;
      const missingRun = (next.page === 'run' || next.page === 'result') && (!run || next.runToken !== run.token);
      const missingDetail = next.page === 'detail' && (!bank || !bank.byId[next.id]);
      const unavailablePage = !bank && (next.overlay || (next.page !== 'catalog' && next.page !== 'settings'));
      const oldSettings = next.overlay === 'settings';
      if (missingRun || missingDetail || missingImage || unavailablePage || oldSettings) {
        const tab = oldSettings ? 'settings' : (bank ? next.tab : 'catalog');
        const page = tab === 'review' ? reviewList : tab;
        const fallback = Object.assign({}, next, { page: page, tab: tab, id: null, overlay: null, scroll: 0, focus: 'page-title' });
        window.history.replaceState(fallback, '');
        applyEntry(fallback);
      } else if (next.page === 'detail' && next.detailIds && next.detailIds.some(function (id) { return !bank.byId[id]; })) {
        const fallback = Object.assign({}, next, { detailIds: null, detailIndex: null });
        if (fallback.overlay === 'detail-book') fallback.overlay = null;
        window.history.replaceState(fallback, '');
        applyEntry(fallback, true);
      } else if (detailIndex !== null && next.page === 'detail' && !next.overlay) {
        const destination = Object.assign({}, next, {
          id: next.detailIds[detailIndex], detailIndex: detailIndex, scroll: 0, focus: 'page-title'
        });
        window.history.replaceState(destination, '');
        applyEntry(destination, true);
      } else if (jumped && next.page === 'run' && !next.overlay) {
        const destination = Object.assign({}, next, { scroll: 0, focus: 'page-title' });
        window.history.replaceState(destination, '');
        applyEntry(destination, true);
      } else applyEntry(next);
    }
  });
  window.hysilensBack = back;
  window.history.scrollRestoration = 'manual';
  applyTheme();
  syncThemeControls();
  if (systemTheme.addEventListener) systemTheme.addEventListener('change', applyTheme);
  else systemTheme.addListener(applyTheme);
  window.addEventListener('message', connectNativeTheme);

  visit('catalog', 'catalog', null, true);
  const catalogLookup = library.load().then(function (saved) {
    return saved || loadBundledCatalog();
  }).catch(function () {
    storageFailed = true;
    return null;
  });
  const versionLookup = fetchJSON('./app-version.json').catch(function () { return null; });
  Promise.all([catalogLookup, versionLookup]).then(function (assets) {
    const version = assets[1];
    if (version && typeof version.version === 'string') appVersion = version.version;
    catalogReady = true;
    if (assets[0]) activateBank(assets[0], true);
    else {
      renderPage();
      if (storageFailed) setImportStatus('无法读取本机资料。你可以重试或重新导入 HTML。', 'error');
    }
  });
}(window.HysilensEngine, window.HysilensCatalog));
