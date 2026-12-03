(function (engine, library) {
  'use strict';

  const $ = function (id) { return document.getElementById(id); };
  const view = $('view');
  const fileInput = $('catalog-file');
  const storageKey = 'hysilens.study.v1';
  const runNames = { study: '看图背诵', quiz: '随机抽考', review: '错题复习' };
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
  let storageIssue = '';
  let importing = false;
  let importStatus = { message: '', tone: '' };
  let entry = null;
  let backPending = false;

  function esc(value) {
    return String(value).replace(/[&<>"']/g, function (character) { return escapes[character]; });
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
    const inAbout = entry && entry.overlay === 'about';
    const notice = $('import-notice');
    const dialogNotice = $('about-import-notice');
    notice.hidden = !importStatus.message || Boolean(inAbout);
    notice.textContent = importStatus.message;
    notice.dataset.tone = importStatus.tone;
    if (dialogNotice) {
      dialogNotice.hidden = !importStatus.message;
      dialogNotice.textContent = importStatus.message;
      dialogNotice.dataset.tone = importStatus.tone;
    }
    document.querySelectorAll('[data-action="import"]').forEach(function (button) { button.disabled = importing; });
  }

  function setImportStatus(message, tone) {
    importStatus = { message: message, tone: tone };
    renderImportStatus();
  }

  function showImportEntry(storageFailed) {
    view.innerHTML = `<section class="import-panel" aria-labelledby="import-title">
      <span class="import-file-icon" aria-hidden="true"></span>
      <h2 id="import-title">导入学习资料</h2>
      <p>选择手机中保存的安全标志离线学习 HTML。导入后可离线查看图样、抽考和复习错题。</p>
      <button id="import-button" class="primary wide" type="button" data-action="import">导入 HTML</button>
      <p class="import-file-types">支持 .html 和 .htm 文件</p>
      ${storageFailed ? '<button class="text-button" type="button" data-action="reload">重试读取本机资料</button>' : ''}
    </section>`;
    if (storageFailed) setImportStatus('无法读取本机资料。你可以重试或重新导入 HTML。', 'error');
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
    $('about-button').hidden = false;
    $('tab-bar').hidden = false;
    window.history.scrollRestoration = 'manual';
    const activeRun = restored && engine.currentId(progress.run);
    const tab = activeRun ? (progress.run.kind === 'review' ? 'mistakes' : 'practice') : 'catalog';
    visit(tab, tab, null, true, true);
    if (activeRun) visit('run', tab);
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

  function currentScope() {
    return engine.filterItems(bank.items, progress.filters, progress.marks);
  }

  function wrongItems() {
    return bank.items.filter(function (item) { return progress.marks[item.id] === 'wrong'; });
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
      if (raw !== null) progress = engine.restoreState(raw, bank);
      storageIssue = '';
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

  function catalogCard(item) {
    const mark = progress.marks[item.id];
    const status = mark === 'known' ? '已掌握' : (mark === 'wrong' ? '待复习' : '');
    return `<button id="card-${item.id}" type="button" class="sign-card" data-open-item="${item.id}">
      <span class="card-image"><img src="${esc(item.images[0])}" alt="" loading="lazy" decoding="async"></span>
      <span class="card-copy">
        <span class="card-meta"><span class="category ${categoryStyles[item.category]}">${esc(item.category)}</span><span>${item.id}</span></span>
        <span class="card-name">${esc(item.name)}</span>
        ${status ? `<span class="card-mark ${mark}">${status}</span>` : ''}
      </span>
    </button>`;
  }

  function catalog() {
    return `<section aria-labelledby="page-title">
      <div class="catalog-heading">
        <div class="overview">
          <h2 class="eyebrow" id="page-title" tabindex="-1">图册</h2>
          <p class="overview-progress"><strong id="known-count"></strong> <span>/ ${bank.items.length} 已掌握</span></p>
        </div>
        <button class="overview-review" data-nav="mistakes" type="button"><span id="wrong-count"></span><span>待复习 ›</span></button>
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
      <div class="result-heading">
        <p id="result-count" role="status"></p>
        <button type="button" id="catalog-practice" class="text-button" data-nav="practice">练习当前范围 ›</button>
      </div>
      <div id="catalog-items"></div>
    </section>`;
  }

  function updateCatalog() {
    const list = currentScope();
    const filters = progress.filters;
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
    $('wrong-count').textContent = wrongItems().length;
    $('result-count').textContent = '当前范围 · ' + list.length + ' 项';
    $('catalog-practice').hidden = !list.length;
    $('catalog-items').innerHTML = list.length
      ? '<div class="cards">' + list.map(catalogCard).join('') + '</div>'
      : '<p class="empty">没有符合条件的标志。<button class="text-button" type="button" data-action="reset-filters">清除筛选</button></p>';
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
        ['name', '名称变更'], ['legacy', '2013 版及对应图样']
      ])}
      <label class="check-field"><input id="filter-unlearned" type="checkbox" ${filters.unlearned ? 'checked' : ''}>仅看未掌握</label>
    </div><button class="primary wide" type="button" data-action="apply-filters">应用筛选</button>`;
  }

  function pictures(item, question) {
    return `<div class="pictures${item.images.length > 1 ? ' multi-picture' : ''}">
      ${item.images.map(function (path, index) {
        const alt = question ? '题面图样 ' + (index + 1) : item.name + '图样 ' + (index + 1);
        const image = `<img src="${esc(path)}" alt="${esc(alt)}" decoding="async">`;
        if (question) return '<div class="picture">' + image + '</div>';
        return `<button class="picture zoom-button" type="button" data-overlay="image" data-id="${item.id}" data-image-index="${index}"
          aria-label="放大${esc(alt)}">${image}<span aria-hidden="true">放大</span></button>`;
      }).join('')}
    </div>`;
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
    if (!item.links.length) return '';
    const links = item.links.map(function (id) {
      const other = bank.byId[id];
      return `<button class="related" id="related-${id}" type="button" data-open-item="${id}">
        <img src="${esc(other.images[0])}" alt="" loading="lazy">
        <span><strong>${esc(other.name)}</strong><small>${esc(other.source)} · ${id}</small></span><span aria-hidden="true">›</span>
      </button>`;
    });
    return `<section class="related-section"><h3>对应图样</h3><p>当前图样 · ${esc(item.source)}</p>${links.join('')}</section>`;
  }

  function detail(item) {
    const mark = progress.marks[item.id];
    return `<section aria-labelledby="page-title">
      <button class="text-button return-link" type="button" data-action="back">‹ 返回</button>
      <header class="section-heading"><p class="caption">${item.id}</p><h2 id="page-title" tabindex="-1">${esc(item.name)}</h2></header>
      <div class="detail-card">${pictures(item, false)}${signInformation(item)}</div>
      <div class="action-row mark-actions">
        <button class="outline-button" type="button" id="toggle-known" data-action="mark" data-mark="known" aria-pressed="${mark === 'known'}">${mark === 'known' ? '已掌握' : '标记已掌握'}</button>
        <button class="outline-button" type="button" id="toggle-wrong" data-action="mark" data-mark="wrong" aria-pressed="${mark === 'wrong'}">${mark === 'wrong' ? '待复习' : '加入错题'}</button>
      </div>
      ${relatedSigns(item)}
    </section>`;
  }

  function continueButton(wrongPage) {
    const run = progress.run;
    if (!engine.currentId(run) || (wrongPage && run.kind !== 'review')) return '';
    return `<section class="resume-card">
      <div><h3>${runNames[run.kind]}</h3><p>进行到第 ${run.results.length + 1} / ${run.queue.length} 题</p></div>
      <button type="button" class="primary" data-action="resume">继续练习</button>
    </section>`;
  }

  function practice() {
    const count = currentScope().length;
    const disabled = count ? '' : 'disabled';
    return `<section aria-labelledby="page-title">
      <header class="section-heading"><h2 id="page-title" tabindex="-1">练习</h2></header>
      ${continueButton(false)}
      <div class="scope-panel"><div><h3>当前范围</h3><p>${count ? count + ' 项标志' : '没有可练习的标志'}</p></div>
        <button class="text-button" type="button" data-nav="catalog">调整范围 ›</button></div>
      <div class="practice-grid">
        <button class="mode-button" type="button" id="start-study" data-action="start" data-kind="study" aria-label="看图背诵" ${disabled}>
          <span class="mode-symbol study-symbol" aria-hidden="true"></span><span><strong>看图背诵</strong><small>按当前范围逐张口述</small></span><span aria-hidden="true">›</span>
        </button>
        <button class="mode-button quiz-mode" type="button" id="start-quiz" data-action="start" data-kind="quiz" aria-label="随机抽考" ${disabled}>
          <span class="mode-symbol quiz-symbol" aria-hidden="true"></span><span><strong>随机抽考</strong><small>每轮最多五题</small></span><span aria-hidden="true">›</span>
        </button>
      </div>
    </section>`;
  }

  function mistakes() {
    const items = wrongItems();
    return `<section aria-labelledby="page-title">
      <header class="section-heading"><h2 id="page-title" tabindex="-1">错题</h2><p>${items.length} 项待复习</p></header>
      ${continueButton(true)}
      ${items.length ? `<button id="start-review" class="primary wide review-start" type="button" data-action="start" data-kind="review">开始复习</button>
        <div class="cards">${items.map(catalogCard).join('')}</div>`
        : '<div class="empty">暂无错题。<button class="text-button" type="button" data-nav="practice">去练习</button></div>'}
    </section>`;
  }

  function result(run) {
    const correct = run.results.filter(function (answer) { return answer.ok; }).length;
    return `<section aria-labelledby="page-title">
      <header class="section-heading"><p class="caption">${runNames[run.kind]}</p><h2 id="page-title" tabindex="-1">本轮结果</h2></header>
      <div class="result-panel"><div class="score"><strong>${correct}</strong><span> / ${run.queue.length}</span></div><p>自评答对</p></div>
      <ul class="result-list">${run.results.map(function (answer) {
        const item = bank.byId[answer.id];
        return `<li><button type="button" data-open-item="${item.id}"><span>${esc(item.name)}</span>
          <span class="${answer.ok ? 'known' : 'wrong'}">${answer.ok ? '答对' : '答错'}</span></button></li>`;
      }).join('')}</ul>
      <div class="action-row">
        <button class="outline-button" type="button" data-action="repeat" ${run.kind === 'review' && !wrongItems().length ? 'disabled' : ''}>再练一轮</button>
        ${wrongItems().length ? '<button class="primary" type="button" data-action="start" data-kind="review">复习错题</button>' : ''}
      </div>
    </section>`;
  }

  function exercise(run) {
    const item = bank.byId[engine.currentId(run)];
    if (!item) return result(run);
    return `<section class="exercise" aria-labelledby="page-title">
      <header class="section-heading exercise-heading">
        <h2 id="page-title" tabindex="-1">${runNames[run.kind]}</h2>
        <p id="run-progress-label">第 ${run.results.length + 1} / ${run.queue.length} 题</p>
      </header>
      <progress value="${run.results.length}" max="${run.queue.length}" aria-label="已答题数"></progress>
      <div class="question-card">${pictures(item, !run.revealed)}
        ${run.revealed ? `<div class="answer" id="revealed-answer"><h3 id="answer-title" tabindex="-1">${esc(item.name)}</h3>
          ${signInformation(item)}${relatedSigns(item)}</div>`
          : '<p class="question-prompt">请口述标志的名称、类别、作用和常见设置位置。</p>'}
      </div>
      ${run.revealed ? `<div class="action-row exercise-actions">
        <button class="outline-button" type="button" id="grade-wrong" data-action="grade" data-result="wrong" data-id="${item.id}">答错</button>
        <button class="primary" type="button" id="grade-correct" data-action="grade" data-result="correct" data-id="${item.id}">答对</button>
      </div>` : '<div class="exercise-actions"><button class="primary wide" id="reveal-answer" type="button" data-action="reveal">显示答案</button></div>'}
    </section>`;
  }

  function about() {
    return `<div class="current-library"><h3>当前资料</h3><p>${esc(bank.fileName)}</p><small>${bank.items.length} 项标志</small></div>
      <p>核心、重点、扩展和对照来自当前资料。抽考采用自评，实际考核以考点要求为准。</p>
      <p id="about-import-notice" class="notice" role="status" hidden></p>
      <button id="replace-import-button" class="outline-button wide" type="button" data-action="import">导入 HTML</button>
      ${appVersion ? '<p class="version-info">应用 v' + esc(appVersion) + '</p>' : ''}`;
  }

  function renderPage() {
    switch (entry.page) {
      case 'practice': view.innerHTML = practice(); break;
      case 'mistakes': view.innerHTML = mistakes(); break;
      case 'detail': view.innerHTML = detail(bank.byId[entry.id]); break;
      case 'run': view.innerHTML = exercise(progress.run); break;
      default:
        view.innerHTML = catalog();
        updateCatalog();
    }
    $('tab-bar').querySelectorAll('[data-nav]').forEach(function (tab) {
      if (tab.dataset.nav === entry.tab) tab.setAttribute('aria-current', 'page');
      else tab.removeAttribute('aria-current');
    });
  }

  function dialogInfo(item) {
    switch (item.overlay) {
      case 'filters': return { title: '筛选', content: filterPanel() };
      case 'restart':
        return { title: '开始新一轮？', content: `<p>开始新一轮会替换当前练习进度。</p>
          <div class="action-row"><button class="outline-button" type="button" data-action="back">取消</button>
          <button class="primary" id="confirm-start" type="button" data-action="confirm-start" data-kind="${esc(item.kind)}">开始新一轮</button></div>` };
      case 'image': {
        const sign = bank.byId[item.imageId];
        return { title: sign.name, content: `<img class="enlarged" src="${esc(sign.images[item.imageIndex])}" alt="${esc(sign.name)} 图样">` };
      }
      default: return { title: '资料说明', content: about() };
    }
  }

  function showDialog() {
    const information = dialogInfo(entry);
    $('dialog').innerHTML = `<header class="dialog-heading"><h2 id="dialog-title">${esc(information.title)}</h2>
      <button class="quiet-button" type="button" data-action="back">关闭</button></header>${information.content}`;
    $('overlay').hidden = false;
    document.body.classList.add('dialog-open');
    $('dialog').focus();
    $('shell').setAttribute('aria-hidden', 'true');
  }

  function hideDialog() {
    $('shell').removeAttribute('aria-hidden');
    document.body.classList.remove('dialog-open');
    $('overlay').hidden = true;
  }

  function restorePosition(position, focus) {
    const scheduledEntry = entry;
    window.requestAnimationFrame(function () {
      if (entry !== scheduledEntry) return;
      const target = focus && $(focus);
      if (target) target.focus({ preventScroll: true });
      window.scrollTo(0, position);
    });
  }

  function refresh(focus, position) {
    const currentPosition = position === undefined ? window.scrollY : position;
    const focused = focus || document.activeElement.id;
    renderPage();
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
    const saved = Object.assign({}, entry, { scroll: window.scrollY, focus: document.activeElement.id || null });
    window.history.replaceState(saved, '');
    entry = saved;
  }

  function visit(page, tab, id, replace, refreshPage) {
    rememberPage();
    const depth = entry ? entry.depth + (replace ? 0 : 1) : 0;
    const next = { hysilens: true, page: page, tab: tab, id: id || null, depth: depth, scroll: 0, focus: 'page-title' };
    window.history[replace ? 'replaceState' : 'pushState'](next, '');
    applyEntry(next, refreshPage);
  }

  function overlay(kind, values) {
    rememberPage();
    const next = Object.assign({}, entry, values, { overlay: kind, depth: entry.depth + 1 });
    window.history.pushState(next, '');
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

  function startRun(kind, pool, replace) {
    const selection = pool || (kind === 'review' ? wrongItems() : currentScope()).map(function (item) { return item.id; });
    const run = engine.createRun(kind, selection);
    if (!run) return;
    commit({ type: 'start', run: run });
    visit('run', kind === 'review' ? 'mistakes' : 'practice', null, replace, true);
  }

  function retryStorage() {
    if (storageIssue === 'read' && !readProgress()) return;
    saveProgress();
    if (entry.page === 'run' && !progress.run) visit(entry.tab, entry.tab, null, true);
    else refresh('page-title');
  }

  function action(button) {
    switch (button.dataset.action) {
      case 'import': fileInput.click(); break;
      case 'back': back(); break;
      case 'mark':
        commit({ type: 'toggle-mark', id: entry.id, mark: button.dataset.mark });
        refresh(button.id);
        break;
      case 'start':
        if (engine.currentId(progress.run)) overlay('restart', { kind: button.dataset.kind });
        else startRun(button.dataset.kind);
        break;
      case 'confirm-start': startRun(button.dataset.kind, null, true); break;
      case 'resume': visit('run', progress.run.kind === 'review' ? 'mistakes' : 'practice'); break;
      case 'repeat':
        startRun(progress.run.kind, progress.run.kind === 'review' ? null : progress.run.selection, true);
        break;
      case 'reveal':
        if (commit({ type: 'reveal' })) {
          renderPage();
          $('answer-title').focus();
        }
        break;
      case 'grade':
        if (commit({ type: 'grade', ok: button.dataset.result === 'correct', id: button.dataset.id })) refresh('page-title', 0);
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
    if (!button || button.disabled) return;
    if (button.dataset.action === 'reload' || button.dataset.action === 'import') {
      action(button);
      return;
    }
    if (!bank) return;
    if (button.dataset.nav) {
      const tab = button.dataset.nav;
      if (entry.page !== tab) visit(tab, tab);
    } else if (button.dataset.openItem) {
      visit('detail', entry.tab, button.dataset.openItem);
    } else if (button.dataset.preset) {
      applyFilters(presets[button.dataset.preset]);
    } else if (button.dataset.overlay) {
      overlay(button.dataset.overlay, { imageId: button.dataset.id, imageIndex: Number(button.dataset.imageIndex) });
    } else action(button);
  }

  document.addEventListener('click', click);
  fileInput.addEventListener('change', importSelection);
  $('overlay').addEventListener('click', function (event) { if (event.target === $('overlay')) back(); });
  view.addEventListener('input', function (event) {
    if (event.target.id === 'sign-search') applyFilters({ query: event.target.value });
  });
  document.addEventListener('keydown', function (event) {
    if (!entry || !entry.overlay) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      back();
    } else if (event.key === 'Tab') {
      const dialog = $('dialog');
      const nodes = dialog.querySelectorAll('button:not([disabled]), input, select');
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
    if (!bank) return;
    if (event.state && event.state.hysilens) {
      const next = event.state;
      const image = next.overlay === 'image' && bank.byId[next.imageId];
      const missingImage = next.overlay === 'image' && (!image || !image.images[next.imageIndex]);
      if ((next.page === 'run' && !progress.run) || (next.page === 'detail' && !bank.byId[next.id]) || missingImage) {
        const fallback = Object.assign({}, next, { page: next.tab, id: null, overlay: null, scroll: 0, focus: 'page-title' });
        window.history.replaceState(fallback, '');
        applyEntry(fallback);
      } else applyEntry(next);
    }
  });
  window.hysilensBack = back;

  let storageFailed = false;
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
    if (assets[0]) activateBank(assets[0], true);
    else showImportEntry(storageFailed);
  });
}(window.HysilensEngine, window.HysilensCatalog));
