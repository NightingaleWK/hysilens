'use strict';

const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { fixture, fixtureHTML } = require('./fixture.cjs');

const web = path.resolve(__dirname, '../../web');
const key = 'hysilens.study.v2';
const legacyKey = 'hysilens.study.v1';
const staticFiles = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/engine.js': ['engine.js', 'text/javascript; charset=utf-8'],
  '/catalog.js': ['catalog.js', 'text/javascript; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8']
};
let server;
let browser;
let origin;

before(async () => {
  server = createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const file = staticFiles[url.pathname];
    if (file) {
      response.writeHead(200, { 'Content-Type': file[1] });
      response.end(readFileSync(path.join(web, file[0])));
    } else if (url.pathname === '/app-version.json') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ version: '0.1.0', versionCode: 1 }));
    } else {
      response.writeHead(404).end();
    }
  });
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  origin = `http://127.0.0.1:${server.address().port}`;
  browser = await chromium.launch();
});

after(async () => {
  if (browser) await browser.close();
  if (server) await new Promise((resolve) => server.close(resolve));
});

async function openPage(t, options = {}) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  context.setDefaultTimeout(10000);
  t.after(() => context.close());
  const external = [];
  await context.route('**/*', (route) => {
    const requested = new URL(route.request().url());
    if (requested.origin === origin) {
      if (requested.pathname === '/study-bank.txt') {
        if (options.bundledHTML === undefined) return route.continue();
        return route.fulfill({ status: 200, contentType: 'text/plain; charset=utf-8', body: options.bundledHTML });
      }
      assert.ok(staticFiles[requested.pathname] || requested.pathname === '/app-version.json');
      return route.continue();
    }
    external.push(requested.href);
    return route.abort();
  });
  if (options.setup) await context.addInitScript(options.setup);
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (error) => errors.push(error.message));
  t.after(() => {
    assert.deepEqual(errors, [], 'no exceptions while using the app');
    assert.deepEqual(external, [], 'all resources are served locally');
  });
  await page.goto(origin);
  if (options.bundledHTML !== undefined) {
    await page.getByText(options.startText || '当前范围 · 6 项', { exact: true }).waitFor();
  } else {
    await page.getByRole('heading', { name: '导入学习资料' }).waitFor();
    if (options.import !== false) {
      await selectFixture(page);
      await page.getByText('当前范围 · 6 项', { exact: true }).waitFor();
    }
  }
  return page;
}

async function selectFixture(page, data = fixture()) {
  await page.locator('#catalog-file').setInputFiles({
    name: data.fileName,
    mimeType: 'text/html',
    buffer: Buffer.from(fixtureHTML(data))
  });
}

test('settings on the import screen handle themes, author and project links', async (t) => {
  const page = await openPage(t, { import: false });
  const theme = () => page.locator('html').getAttribute('data-theme');
  const settings = page.locator('#nav-settings');
  const quickTheme = page.locator('#theme-button');
  const authorUrl = 'https://nightingalewk.cn/';
  const projectUrl = 'https://github.com/NightingaleWK/hysilens';

  await page.emulateMedia({ colorScheme: 'dark' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'dark');
  assert.equal(await quickTheme.getAttribute('data-appearance'), 'system');
  await quickTheme.click();
  assert.equal(await theme(), 'light');
  await settings.click();
  await page.getByRole('heading', { name: '设置', exact: true }).waitFor();
  assert.equal(await settings.getAttribute('aria-current'), 'page');
  assert.ok(await page.getByRole('radio', { name: '浅色', exact: true }).isChecked());
  await quickTheme.click();
  assert.ok(await page.getByRole('radio', { name: '深色', exact: true }).isChecked());
  await page.reload();
  assert.equal(await theme(), 'dark');

  await settings.click();
  assert.equal(await page.evaluate(() => window.hysilensBack()), true);
  await page.getByRole('heading', { name: '导入学习资料' }).waitFor();
  await page.waitForFunction(() => document.activeElement.id === 'nav-settings');
  await settings.click();
  await quickTheme.click();
  assert.ok(await page.getByRole('radio', { name: '跟随系统', exact: true }).isChecked());
  assert.equal(await theme(), 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await page.waitForFunction(() => document.documentElement.dataset.theme === 'light');
  await page.getByText('深色', { exact: true }).click();
  assert.equal(await theme(), 'dark');
  assert.equal(await quickTheme.getAttribute('data-appearance'), 'dark');

  await page.locator('#replace-import-button').focus();
  await page.keyboard.press('Tab');
  const author = page.getByRole('link', { name: '作者 NightingaleWK' });
  assert.equal(await author.getAttribute('href'), authorUrl);
  assert.ok(await author.evaluate((link) => document.activeElement === link));
  await page.route(authorUrl, (route) => route.fulfill({ body: '作者网站' }));
  await Promise.all([page.waitForURL(authorUrl), page.keyboard.press('Enter')]);

  await page.goBack();
  await page.getByRole('heading', { name: '导入学习资料' }).waitFor();
  await settings.click();
  await page.locator('#page-title:focus').waitFor();
  await author.focus();
  await page.keyboard.press('Tab');
  const project = page.getByRole('link', { name: '开源项目 GitHub · NightingaleWK/hysilens' });
  assert.equal(await project.getAttribute('href'), projectUrl);
  assert.ok(await project.evaluate((link) => document.activeElement === link));
  await page.route(projectUrl, (route) => route.fulfill({ body: '项目源码' }));
  await Promise.all([page.waitForURL(projectUrl), page.keyboard.press('Enter')]);
});

test('touching both scroll edges keeps the four bottom tabs in place', async (t) => {
  const page = await openPage(t);
  await page.setViewportSize({ width: 320, height: 480 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  const footer = page.locator('#tab-bar');
  const main = page.locator('#main');
  const frame = await footer.boundingBox();
  assert.equal(frame.y + frame.height, 480);
  assert.equal(await footer.getByRole('button').count(), 4);
  const maximum = await main.evaluate((element) => element.scrollHeight - element.clientHeight);
  assert.ok(maximum > 0);

  const client = await page.context().newCDPSession(page);
  async function drag(from, to) {
    await client.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [{ x: 170, y: from }] });
    for (const fraction of [.3, .65, 1]) {
      const y = Math.round(from + fraction * (to - from));
      await client.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [{ x: 170, y }] });
      assert.deepEqual(await footer.boundingBox(), frame);
    }
    await client.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await drag(160, 255);
  assert.equal(await main.evaluate((element) => element.scrollTop), 0);
  await main.evaluate((element) => { element.scrollTop = element.scrollHeight; });
  await drag(255, 160);
  assert.ok(Math.abs(await main.evaluate((element) => element.scrollTop) - maximum) <= 1);
  assert.equal(await page.evaluate(() => window.scrollY), 0);

  await page.setViewportSize({ width: 460, height: 260 });
  const search = page.getByRole('searchbox', { name: '搜索标志' });
  await search.click();
  await search.fill('测试');
  const shortFrame = await footer.boundingBox();
  assert.equal(shortFrame.y + shortFrame.height, 260);
  assert.ok((await search.boundingBox()).y < shortFrame.y);

  const pressable = await page.locator('.sign-card, .tabs button, #theme-button').evaluateAll((buttons) => buttons.map((button) => [
    getComputedStyle(button).webkitTapHighlightColor,
    getComputedStyle(button).userSelect,
    button.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }))
  ]));
  assert.ok(pressable.length >= 6);
  assert.ok(pressable.every(([highlight, select, menu]) => highlight === 'rgba(0, 0, 0, 0)' && select === 'none' && !menu));
  assert.ok(await search.evaluate((input) => {
    input.setSelectionRange(0, 2);
    return input.selectionEnd - input.selectionStart === 2 &&
      input.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true }));
  }));
  await page.locator('#nav-catalog').focus();
  await page.keyboard.press('Tab');
  assert.ok(await page.locator('#nav-practice').evaluate((button) =>
    document.activeElement === button && getComputedStyle(button).outlineWidth !== '0px'));
});

test('a packaged bank opens the catalog and saved imports take priority on reload', async (t) => {
  const bundled = fixture();
  bundled.items[0].name = '内置测试标志';
  const page = await openPage(t, { bundledHTML: fixtureHTML(bundled) });
  await page.locator('#card-G1-01').getByText('内置测试标志', { exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: '导入学习资料' }).count(), 0);
  assert.equal(await page.evaluate(() => window.importedScriptRan), undefined);
  assert.equal(await page.evaluate(() => window.HysilensCatalog.load()), null);

  await page.locator('#card-G1-01').click();
  await page.locator('#detail-favorite').click();
  await page.reload();
  await page.locator('#card-G1-01').click();
  await page.locator('#detail-favorite[aria-pressed="true"]').waitFor();
  await page.locator('#page-back').click();
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByText('内置学习资料.html', { exact: true }).waitFor();
  await selectFixture(page);
  await page.locator('#card-G1-01').getByText('测试警告甲', { exact: true }).waitFor();
  await page.reload();
  await page.locator('#card-G1-01').getByText('测试警告甲', { exact: true }).waitFor();
  await page.locator('#card-G1-01').click();
  await page.locator('#detail-favorite[aria-pressed="true"]').waitFor();
});

test('a failed saved-bank lookup offers retry and preserves progress for the imported bank', async (t) => {
  const page = await openPage(t, { bundledHTML: fixtureHTML(), setup: () => {
    const originalOpen = IDBFactory.prototype.open;
    IDBFactory.prototype.open = function (...args) {
      if (sessionStorage.getItem('testFailCatalogLookup')) throw new Error('fixture catalog lookup failure');
      return originalOpen.apply(this, args);
    };
  } });
  const imported = fixture();
  imported.items[0].id = 'G1-71';
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await selectFixture(page, imported);
  await page.locator('#card-G1-71').click();
  await page.locator('#detail-favorite').click();
  const snapshot = await page.evaluate((value) => localStorage.getItem(value), key);
  assert.equal(JSON.parse(snapshot).stars['G1-71'], true);

  await page.evaluate(() => { sessionStorage.setItem('testFailCatalogLookup', '1'); });
  await page.reload();
  await page.getByText('无法读取本机资料。你可以重试或重新导入 HTML。').waitFor();
  assert.equal(await page.locator('.sign-card').count(), 0);
  assert.equal(await page.evaluate((value) => localStorage.getItem(value), key), snapshot);

  await page.evaluate(() => { sessionStorage.removeItem('testFailCatalogLookup'); });
  await page.getByRole('button', { name: '重试读取本机资料' }).click();
  await page.locator('#card-G1-71').click();
  await page.locator('#detail-favorite[aria-pressed="true"]').waitFor();
});

test('an invalid packaged bank falls back to HTML import', async (t) => {
  const page = await openPage(t, { import: false });
  await page.route('**/study-bank.txt', (route) => route.fulfill({
    status: 200, contentType: 'text/plain; charset=utf-8', body: '<script>const DATA = [];</script>'
  }));
  await page.reload();
  await page.getByRole('heading', { name: '导入学习资料' }).waitFor();
  await selectFixture(page);
  await page.getByText('当前范围 · 6 项', { exact: true }).waitFor();
});

test('catalog details support zoom, source links, Android back, combined filters and readable narrow layout', async (t) => {
  const data = fixture();
  data.items.find((item) => item.id === 'F-01').links = ['G1-07'];
  const page = await openPage(t, { bundledHTML: fixtureHTML(data) });
  assert.equal(await page.locator('.sign-card').count(), 6);
  await page.waitForFunction(() => document.querySelector('.sign-card img').naturalWidth > 0);
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByText('应用 v0.1.0', { exact: true }).waitFor();
  await page.getByText('内置学习资料.html', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.hysilensBack()), true);

  await page.locator('#card-G1-07').click();
  await page.getByRole('heading', { name: '测试警告乙' }).waitFor();
  assert.equal(await page.locator('#tab-bar').isVisible(), false);
  assert.equal(await page.getByRole('button', { name: '收藏', exact: true }).count(), 1);
  const comparison = page.getByRole('region', { name: '新旧图样对照' });
  assert.deepEqual(await comparison.locator('.comparison-edition').allTextContents(), ['2025 年版', '2013 年版']);
  await comparison.locator('.is-current').getByText('测试警告乙', { exact: true }).waitFor();
  assert.equal(await comparison.getByText('测试检修甲').count(), 0);
  await page.getByRole('heading', { name: '相关检修示意' }).waitFor();
  assert.match(await page.locator('#related-F-01').textContent(), /学习示意/);
  await comparison.getByRole('button', { name: '放大2013 年版 测试对照甲图样 1' }).click();
  await page.getByRole('dialog').getByRole('heading', { name: '测试对照甲' }).waitFor();
  await page.getByRole('dialog').getByText('测试电气标准 2013 · E4-02', { exact: true }).waitFor();
  assert.equal(await page.getByRole('dialog').getByRole('button', { name: '收藏', exact: true }).count(), 0);
  assert.equal(await page.evaluate(() => window.hysilensBack()), true);
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page.waitForFunction(() => document.activeElement.id === 'zoom-E4-02-0');
  assert.match(await comparison.locator('#version-E4-02').textContent(), /切换此版/);
  await comparison.locator('#version-E4-02').click();
  await page.getByRole('heading', { name: '测试对照甲', exact: true }).waitFor();
  await comparison.locator('.is-current').getByText('测试对照甲', { exact: true }).waitFor();
  await page.locator('#detail-favorite').click();
  await page.locator('#detail-favorite[aria-pressed="true"]').waitFor();
  await page.getByRole('button', { name: '下一题', exact: true }).click();
  await page.getByRole('heading', { name: '测试禁止甲', exact: true }).waitFor();
  await page.locator('#detail-favorite[aria-pressed="false"]').waitFor();
  assert.equal(await page.evaluate(() => window.hysilensBack()), true);
  await page.getByRole('heading', { name: '图册', exact: true }).waitFor();
  await page.waitForFunction(() => document.activeElement.id === 'card-G1-07');
  assert.equal(await page.evaluate(() => window.hysilensBack()), false);

  await page.locator('#card-G2-08').click();
  await page.getByRole('button', { name: '标记已掌握' }).click();
  await page.getByRole('button', { name: '返回' }).click();
  await page.getByRole('button', { name: '筛选' }).click();
  await page.getByLabel('复习范围').selectOption('all');
  await page.getByLabel('类别', { exact: true }).selectOption('禁止');
  await page.getByLabel('来源', { exact: true }).selectOption('G');
  await page.getByLabel('仅看未掌握').check();
  await page.getByRole('button', { name: '应用筛选' }).click();
  await page.getByText('当前范围 · 1 项', { exact: true }).waitFor();
  assert.equal(await page.locator('.sign-card').getAttribute('id'), 'card-G2-09');
  await page.getByRole('searchbox', { name: '搜索标志' }).fill('测试检修');
  await page.getByText('没有符合条件的标志。').waitFor();
  await page.getByRole('button', { name: '清除筛选' }).click();
  await page.getByText('当前范围 · 9 项', { exact: true }).waitFor();
  await page.getByRole('button', { name: '新旧对照' }).click();
  const group = page.locator('.comparison-group');
  const search = page.getByRole('searchbox', { name: '搜索标志' });
  await page.getByText('当前范围 · 1 组', { exact: true }).waitFor();
  assert.equal(await group.count(), 1);
  for (const query of ['测试对照甲', 'G1-07']) {
    await search.fill(query);
    assert.equal(await group.count(), 1);
    assert.equal(await group.locator('[data-open-item]').count(), 2);
  }
  await search.fill('测试检修甲');
  await page.getByText('当前范围 · 0 组', { exact: true }).waitFor();
  await search.fill('');
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  await group.locator('#card-E4-02').click();
  await comparison.locator('.is-current').getByText('测试对照甲', { exact: true }).waitFor();
  await page.locator('#detail-favorite[aria-pressed="true"]').waitFor();
  await comparison.locator('#version-G1-07').click();
  await page.getByRole('button', { name: '题表', exact: true }).click();
  await page.getByRole('dialog').locator('[aria-current="step"]').getByText('G1-07', { exact: true }).waitFor();
  await page.getByRole('dialog').getByRole('button', { name: '关闭', exact: true }).click();
  assert.ok(await page.locator('#main').evaluate((main) => main.scrollWidth <= main.clientWidth));
  await page.getByRole('button', { name: '返回' }).click();
  await page.getByText('当前范围 · 1 组', { exact: true }).waitFor();
  await page.getByRole('button', { name: '新版专题' }).click();
  await page.getByText('当前范围 · 3 项', { exact: true }).waitFor();

  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  await page.getByRole('button', { name: '筛选' }).click();
  assert.ok(await page.getByRole('dialog').isVisible());
  await page.getByRole('button', { name: '应用筛选' }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
});

test('the detail book keeps the opened filtered list until returning to the catalog', async (t) => {
  const page = await openPage(t, { bundledHTML: fixtureHTML() });
  await page.setViewportSize({ width: 320, height: 640 });
  await page.getByRole('button', { name: '全部', exact: true }).click();
  await page.getByRole('button', { name: '筛选' }).click();
  await page.getByLabel('仅看未掌握').check();
  await page.getByRole('button', { name: '应用筛选' }).click();
  await page.getByRole('searchbox', { name: '搜索标志' }).fill('测试禁止');
  await page.getByText('当前范围 · 2 项', { exact: true }).waitFor();
  assert.equal(await page.locator('[data-action="star"]').count(), 0);
  await page.locator('#card-G2-08').click();
  const dock = page.locator('#action-dock');
  const buttons = dock.getByRole('button');
  assert.equal(await buttons.count(), 5);
  const buttonY = await buttons.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect().top));
  assert.ok(buttonY.every((top) => top === buttonY[0]));
  assert.ok(await page.getByRole('button', { name: '上一题', exact: true }).isDisabled());
  await page.locator('#toggle-known').click();
  await page.locator('#toggle-known[aria-pressed="true"]').waitFor();
  await page.getByRole('button', { name: '题表', exact: true }).click();
  const book = page.getByRole('dialog');
  assert.deepEqual(await book.locator('.detail-book-row small').allTextContents(), ['G2-08', 'G2-09']);
  await book.locator('#detail-book-1').click();
  await page.getByRole('heading', { name: '测试禁止乙', exact: true }).waitFor();
  assert.ok(await page.getByRole('button', { name: '下一题', exact: true }).isDisabled());
  await page.getByRole('button', { name: '上一题', exact: true }).click();
  await page.locator('#toggle-known[aria-pressed="true"]').waitFor();
  assert.equal(await page.evaluate(() => window.hysilensBack()), true);
  await page.getByText('当前范围 · 1 项', { exact: true }).waitFor();
  assert.equal(await page.locator('#known-count').textContent(), '1');
  assert.equal(await page.locator('.sign-card').getAttribute('id'), 'card-G2-09');
  assert.equal(await page.getByRole('searchbox', { name: '搜索标志' }).inputValue(), '测试禁止');
  await page.waitForFunction(() => document.activeElement.id === 'page-title');
  assert.ok(await page.locator('#tab-bar').isVisible());
});

test('a quiz preserves its queue across reload and stars and mistakes can both keep and clear correct items', async (t) => {
  const page = await openPage(t);
  await page.getByRole('button', { name: '练习', exact: true }).click();
  await page.getByRole('button', { name: '随机抽考', exact: true }).click();
  await page.getByRole('button', { name: '开始抽考', exact: true }).click();
  await page.getByText('第 1 / 5 题', { exact: true }).waitFor();
  await page.setViewportSize({ width: 320, height: 640 });
  assert.equal(await page.locator('#tab-bar').isVisible(), false);
  assert.equal(await page.locator('#revealed-answer').count(), 0);
  assert.equal(await page.locator('.comparison-detail').count(), 0);
  assert.equal(await page.locator('#grade-wrong').count(), 0);
  assert.match(await page.locator('.question-card img').first().getAttribute('alt'), /^题面图样/);
  const first = await page.locator('.question-card img').first().getAttribute('src');
  assert.equal(await page.getByRole('button', { name: '查看详情', exact: true }).count(), 0);
  await page.getByRole('button', { name: '显示答案', exact: true }).click();
  await page.getByRole('heading', { name: '口述答案', exact: true }).waitFor();
  const dock = page.locator('#action-dock');
  const positions = await dock.getByRole('button').evaluateAll((buttons) => buttons.map((button) => button.getBoundingClientRect().top));
  assert.equal(positions.length, 5);
  assert.ok(positions.every((top) => top === positions[0]));
  assert.ok((await dock.boundingBox()).height < 60);
  await page.getByRole('button', { name: '查看详情', exact: true }).click();
  assert.equal(await page.getByRole('button', { name: '题表', exact: true }).count(), 0);
  await page.locator('#detail-favorite').click();
  await page.locator('#detail-favorite[aria-pressed="true"]').waitFor();
  await page.locator('#page-back').click();
  await page.getByRole('heading', { name: '随机抽考', exact: true }).waitFor();
  await page.getByRole('button', { name: '答错', exact: true }).click();
  await page.getByText('第 2 / 5 题', { exact: true }).waitFor();
  const second = await page.locator('.question-card img').first().getAttribute('src');
  assert.notEqual(second, first);
  await page.reload();
  await page.getByText('第 2 / 5 题', { exact: true }).waitFor();
  assert.equal(await page.locator('.question-card img').first().getAttribute('src'), second);
  assert.equal(await page.locator('#revealed-answer').count(), 0);
  await page.getByRole('button', { name: '上一题', exact: true }).click();
  await page.getByText('本题答错', { exact: true }).waitFor();
  await page.getByText('答对 0 次 · 答错 1 次', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: '答对', exact: true }).count(), 0);
  await page.getByRole('button', { name: '下一题', exact: true }).click();

  for (let question = 2; question <= 5; question += 1) {
    await page.getByText(`第 ${question} / 5 题`, { exact: true }).waitFor();
    await page.getByRole('button', { name: '显示答案', exact: true }).click();
    await page.getByRole('button', { name: '答对', exact: true }).click();
  }
  await page.getByRole('heading', { name: '本轮结果' }).waitFor();
  assert.equal(await page.locator('#tab-bar').isVisible(), false);
  assert.equal(await page.locator('[data-action="star"]').count(), 0);
  assert.equal((await page.locator('.score').textContent()).trim(), '4 / 5');
  await page.locator('.result-item').first().click();
  await page.getByText('第 1 / 5 题', { exact: true }).waitFor();
  await page.getByText('本题答错', { exact: true }).waitFor();
  await page.getByRole('button', { name: '返回结果', exact: true }).click();
  await page.getByRole('heading', { name: '本轮结果' }).waitFor();
  await page.getByRole('button', { name: '复习错题', exact: true }).click();
  await page.getByRole('button', { name: '顺序复习', exact: true }).click();
  await page.getByText('第 1 / 1 题', { exact: true }).waitFor();
  assert.equal(await page.locator('.question-card img').first().getAttribute('src'), first);
  await page.getByRole('button', { name: '显示答案', exact: true }).click();
  await page.getByRole('button', { name: '答对', exact: true }).click();
  await page.getByRole('heading', { name: '本轮结果' }).waitFor();
  await page.locator('#page-back').click();
  await page.getByRole('button', { name: '复习', exact: true }).click();
  await page.getByText('已答对', { exact: true }).waitFor();
  await page.locator('#review-stars').click();
  await page.getByText('已答对', { exact: true }).waitFor();
  await page.getByRole('button', { name: '开始复习', exact: true }).click();
  await page.getByRole('button', { name: '随机复习', exact: true }).click();
  await page.getByText('第 1 / 1 题', { exact: true }).waitFor();
  await page.getByRole('button', { name: '显示答案', exact: true }).click();
  await page.getByRole('button', { name: '答对', exact: true }).click();
  await page.getByRole('heading', { name: '本轮结果' }).waitFor();
  await page.locator('#page-back').click();
  await page.getByRole('button', { name: '复习', exact: true }).click();
  await page.getByRole('button', { name: '错题', exact: true }).click();
  await page.getByRole('button', { name: '清除已答对', exact: true }).click();
  await page.getByText('暂无错题。答错的题会自动出现在这里。', { exact: false }).waitFor();
  await page.getByRole('button', { name: '撤销', exact: true }).click();
  await page.getByText('已答对', { exact: true }).waitFor();
  await page.locator('#review-stars').click();
  await page.getByRole('button', { name: '清除已答对', exact: true }).click();
  await page.getByText('暂无收藏。', { exact: false }).waitFor();
  await page.getByRole('button', { name: '错题', exact: true }).click();
  await page.locator('.sign-card').click();
  await page.getByText('答对 2 次 · 答错 1 次', { exact: true }).waitFor();
});

test('practice scope stays independent and supports multi-select, random recitation and a custom quiz count', async (t) => {
  const page = await openPage(t);
  await page.getByRole('button', { name: '新版专题', exact: true }).click();
  await page.getByRole('searchbox', { name: '搜索标志' }).fill('测试警告乙');
  await page.getByText('当前范围 · 1 项', { exact: true }).waitFor();
  await page.getByRole('button', { name: '练习', exact: true }).click();
  await page.getByText('可练 6 题', { exact: true }).waitFor();

  await page.getByRole('button', { name: '选择题库', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox', { name: '核心', exact: true }).uncheck();
  assert.equal(await dialog.getByRole('button', { name: '确定' }).isEnabled(), false);
  await dialog.getByRole('checkbox', { name: '全部', exact: true }).check();
  await dialog.getByText('可练 9 题', { exact: true }).waitFor();
  for (const name of ['核心', '新版专题', '新旧对照']) await dialog.getByRole('checkbox', { name, exact: true }).check();
  assert.equal(await dialog.getByRole('checkbox', { name: '全部', exact: true }).isChecked(), false);
  await dialog.getByText('可练 8 题', { exact: true }).waitFor();
  await dialog.getByRole('button', { name: '确定' }).click();
  await page.getByText('核心、新版专题、新旧对照', { exact: true }).waitFor();
  await page.getByRole('button', { name: '看图背诵', exact: true }).click();
  await dialog.getByRole('button', { name: '随机背诵', exact: true }).click();
  await page.getByText('第 1 / 8 题', { exact: true }).waitFor();
  const started = await page.evaluate((value) => JSON.parse(localStorage.getItem(value)), key);
  assert.equal(started.run.order, 'random');
  assert.equal(new Set(started.run.queue).size, 8);

  await page.locator('#page-back').click();
  await page.getByRole('button', { name: '随机抽考', exact: true }).click();
  const count = dialog.getByRole('spinbutton', { name: '抽考题数' });
  await count.fill('9');
  assert.equal(await dialog.getByRole('button', { name: '开始抽考' }).isEnabled(), false);
  await count.fill('7');
  await dialog.getByRole('button', { name: '开始抽考' }).click();
  await dialog.getByRole('heading', { name: '开始新一轮？' }).waitFor();
  await dialog.getByRole('button', { name: '开始新一轮' }).click();
  await page.getByText('第 1 / 7 题', { exact: true }).waitFor();
});

test('a finished question opened from its result can return through Android Back or the result button', async (t) => {
  const page = await openPage(t);
  await page.getByRole('button', { name: '练习', exact: true }).click();
  await page.getByRole('button', { name: '随机抽考', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('spinbutton', { name: '抽考题数' }).fill('1');
  await dialog.getByRole('button', { name: '开始抽考', exact: true }).click();
  await page.locator('#page-back').click();
  await page.getByRole('button', { name: '继续练习', exact: true }).click();
  await page.getByRole('button', { name: '显示答案', exact: true }).click();
  await page.getByRole('button', { name: '答对', exact: true }).click();
  await page.getByRole('heading', { name: '本轮结果', exact: true }).waitFor();

  await page.locator('.result-item').click();
  await page.getByText('本题答对', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.hysilensBack()), true);
  await page.getByRole('heading', { name: '本轮结果', exact: true }).waitFor();
  await page.getByRole('button', { name: '题本', exact: true }).click();
  await dialog.getByRole('button', { name: '第 1 题，答对', exact: true }).click();
  await page.getByRole('button', { name: '返回结果', exact: true }).click();
  await page.getByRole('heading', { name: '本轮结果', exact: true }).waitFor();
});

test('the question book remembers a deep selection and a scrolled position at narrow width', async (t) => {
  const data = fixture();
  const base = data.items[0];
  for (let index = 0; index < 100; index += 1) {
    data.items.push({ ...base, id: `G1-${index + 100}`, priority: '重点', name: `练习样例 ${index + 1}` });
  }
  const page = await openPage(t, { bundledHTML: fixtureHTML(data) });
  await page.setViewportSize({ width: 320, height: 540 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.getByRole('button', { name: '练习', exact: true }).click();
  await page.getByRole('button', { name: '选择题库', exact: true }).click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('checkbox', { name: '全部', exact: true }).check();
  await dialog.getByRole('button', { name: '确定' }).click();
  await page.getByRole('button', { name: '看图背诵', exact: true }).click();
  await dialog.getByRole('button', { name: '顺序背诵', exact: true }).click();
  await page.getByText('第 1 / 109 题', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: '上一题', exact: true }).isEnabled(), false);
  await page.getByRole('button', { name: '题本', exact: true }).click();
  const grid = dialog.locator('#book-grid');
  assert.equal(await grid.getByRole('button').count(), 109);
  assert.equal(await grid.getByText(/练习样例|测试警告/).count(), 0);
  const target = dialog.getByRole('button', { name: '第 78 题，未答', exact: true });
  await target.scrollIntoViewIfNeeded();
  // Two taps can reach the dialog before the first tap's history Back completes.
  await target.evaluate((button) => {
    button.click();
    button.click();
  });
  await page.getByText('第 78 / 109 题', { exact: true }).waitFor();
  await page.getByRole('button', { name: '显示答案', exact: true }).click();
  await page.getByRole('button', { name: '答对', exact: true }).click();
  await page.getByText('第 79 / 109 题', { exact: true }).waitFor();
  await page.getByRole('button', { name: '题本', exact: true }).click();
  await dialog.getByText('已答 1 / 109 题', { exact: true }).waitFor();
  const retained = dialog.getByRole('button', { name: '第 78 题，答对', exact: true });
  assert.ok(await grid.evaluate((node) => node.scrollTop > node.clientHeight));
  const gridBox = await grid.boundingBox();
  const selectedBox = await retained.boundingBox();
  assert.ok(selectedBox.y + selectedBox.height > gridBox.y && selectedBox.y < gridBox.y + gridBox.height,
    JSON.stringify({ selectedBox, gridBox }));
  assert.ok(await grid.evaluate((node) => node.scrollWidth <= node.clientWidth));

  const anchor = await grid.evaluate((node) => {
    node.scrollTop = node.children[33].offsetTop;
    return Number(Array.from(node.children).find((item) => item.offsetTop + item.offsetHeight > node.scrollTop).dataset.cursor);
  });
  assert.equal(await page.evaluate(() => window.hysilensBack()), true);
  await dialog.waitFor({ state: 'hidden' });
  await page.reload();
  await page.getByText('第 79 / 109 题', { exact: true }).waitFor();
  await page.getByRole('button', { name: '题本', exact: true }).click();
  const anchored = await dialog.locator('#book-question-' + anchor).boundingBox();
  assert.ok(Math.abs(anchored.y - (await grid.boundingBox()).y) <= 1);
  await dialog.getByRole('button', { name: '关闭', exact: true }).click();
  await page.getByRole('button', { name: '上一题', exact: true }).click();
  await page.getByText('本题答对', { exact: true }).waitFor();
  assert.ok(await page.locator('#main').evaluate((node) => node.scrollWidth <= node.clientWidth));
});

test('an existing v1 round migrates once and resumes the same revealed question', async (t) => {
  const page = await openPage(t, { bundledHTML: fixtureHTML(), startText: '第 2 / 5 题', setup: () => {
    const selection = ['G1-01', 'G1-07', 'G2-08', 'G3-01', 'G4-01', 'F-01'];
    if (!localStorage.getItem('hysilens.study.v1')) {
      localStorage.setItem('hysilens.study.v1', JSON.stringify({
        schemaVersion: 1, filters: { level: '核心', topic: 'all' },
        marks: { 'G1-01': 'wrong', 'G4-01': 'known' },
        run: { kind: 'quiz', selection, queue: selection.slice(0, 5), results: [{ id: 'G1-01', ok: false }], revealed: true }
      }));
    }
  } });
  const legacy = await page.evaluate((value) => localStorage.getItem(value), legacyKey);
  await page.getByRole('heading', { name: '测试警告乙', exact: true }).waitFor();
  await page.getByRole('button', { name: '答对', exact: true }).click();
  await page.reload();
  await page.getByText('第 3 / 5 题', { exact: true }).waitFor();
  const migrated = await page.evaluate((value) => JSON.parse(localStorage.getItem(value)), key);
  assert.equal(migrated.schemaVersion, 2);
  assert.equal(migrated.marks['G4-01'], 'known');
  assert.equal(migrated.mistakes['G1-01'], true);
  assert.deepEqual(migrated.attempts['G1-01'], { correct: 0, wrong: 1, last: 'wrong' });
  assert.deepEqual(migrated.attempts['G1-07'], { correct: 1, wrong: 0, last: 'correct' });
  assert.equal(await page.evaluate((value) => localStorage.getItem(value), legacyKey), legacy);
});

test('progress read errors retain the persisted data and a write can be retried', async (t) => {
  const invalid = await openPage(t, { setup: () => { localStorage.setItem('hysilens.study.v1', '{invalid'); } });
  await invalid.getByText('本机记录无法读取，本次进度暂存在页面中。').waitFor();
  await invalid.locator('#card-G1-01').click();
  await invalid.locator('#detail-favorite').click();
  assert.equal(await invalid.evaluate((value) => localStorage.getItem(value), legacyKey), '{invalid');
  assert.equal(await invalid.evaluate((value) => localStorage.getItem(value), key), null);

  const page = await openPage(t, { setup: () => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (storageKey, value) {
      if (window.testWriteFails) throw new Error('fixture storage write failure');
      original.call(this, storageKey, value);
    };
  } });
  await page.evaluate(() => { window.testWriteFails = true; });
  await page.locator('#card-G1-01').click();
  await page.locator('#detail-favorite').click();
  await page.getByText('本次进度尚未保存到手机。').waitFor();
  await page.evaluate(() => { window.testWriteFails = false; });
  await page.getByRole('button', { name: '重试保存' }).click();
  await page.getByText('本次进度尚未保存到手机。').waitFor({ state: 'hidden' });
  await page.reload();
  await page.getByRole('button', { name: '复习', exact: true }).click();
  await page.locator('#review-stars').click();
  await page.locator('#card-G1-01').click();
  await page.locator('#detail-favorite[aria-pressed="true"]').waitFor();
  await page.locator('#detail-favorite').click();
  await page.locator('#page-back').click();
  await page.getByText('暂无收藏。', { exact: false }).waitFor();
});

test('first-run chooser, bad file and cancellation leave the import usable', async (t) => {
  const page = await openPage(t, { import: false });
  assert.ok(await page.locator('#tab-bar').isVisible());
  assert.ok(await page.locator('#nav-practice').isDisabled());
  assert.ok(await page.locator('#nav-review').isDisabled());
  assert.equal(await page.evaluate(() => window.hysilensBack()), false);
  const pickerOpening = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '导入 HTML', exact: true }).click();
  const picker = await pickerOpening;
  assert.equal(picker.isMultiple(), false);
  await picker.setFiles([]);
  await page.getByRole('heading', { name: '导入学习资料' }).waitFor();
  await page.locator('#catalog-file').setInputFiles({
    name: '错误.pdf', mimeType: 'application/pdf', buffer: Buffer.from('not HTML')
  });
  await page.getByText('导入失败。请选择 .html 或 .htm 离线学习文件。').waitFor();

  const validName = '错误的网页.html';
  await page.locator('#catalog-file').setInputFiles({
    name: validName, mimeType: 'text/html', buffer: Buffer.from('<p>一般网页</p>')
  });
  await page.getByText('导入失败。文件中没有找到安全标志学习数据。请选用离线学习 HTML。').waitFor();
  await selectFixture(page);
  await page.getByText('已导入 9 项标志。', { exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.importedScriptRan), undefined);
  await page.reload();
  await page.getByText('当前范围 · 6 项', { exact: true }).waitFor();
  assert.equal(await page.getByRole('button', { name: '导入 HTML', exact: true }).count(), 0);
});

test('secondary import preserves progress and a failed or aborted import preserves the previous active bank', async (t) => {
  const page = await openPage(t, { setup: () => {
    const originalPut = IDBObjectStore.prototype.put;
    IDBObjectStore.prototype.put = function (...args) {
      const request = originalPut.apply(this, args);
      if (window.testAbortCatalog && this.name === 'catalogs') {
        request.addEventListener('success', () => request.transaction.abort(), { once: true });
      }
      return request;
    };
    const originalRead = FileReader.prototype.readAsText;
    FileReader.prototype.readAsText = function (...args) {
      if (window.testFailRead) {
        setTimeout(() => this.dispatchEvent(new Event('error')), 0);
      } else originalRead.apply(this, args);
    };
  } });

  await page.locator('#card-G1-01').click();
  await page.locator('#detail-favorite').click();
  await page.locator('#page-back').click();
  await page.getByRole('button', { name: '设置', exact: true }).click();
  const replacement = fixture();
  replacement.fileName = '另一份学习资料.html';
  replacement.items[0].name = '替换后的测试标志';

  await page.evaluate(() => { window.testFailRead = true; });
  await selectFixture(page, replacement);
  await page.getByText('导入失败。读取文件失败，请重新选择。', { exact: true }).waitFor();
  await page.evaluate(() => { window.testFailRead = false; });
  const broken = fixture();
  broken.items[0].images[0] = 'data:image/png;base64,iVBORw0KGgo=';
  await selectFixture(page, broken);
  await page.getByText('导入失败。内嵌 JPEG 或 PNG 图样无法打开。', { exact: true }).waitFor();

  const cancel = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '导入 HTML', exact: true }).click();
  await (await cancel).setFiles([]);
  await page.getByText('测试学习资料.html', { exact: true }).waitFor();

  await page.evaluate(() => { window.testAbortCatalog = true; });
  await selectFixture(page, replacement);
  await page.getByText('导入失败。无法保存资料到手机。请确认本机存储可用后重试。', { exact: true }).waitFor();
  await page.reload();
  await page.locator('#card-G1-01').getByText('测试警告甲', { exact: true }).waitFor();
  await page.locator('#card-G1-01').click();
  await page.locator('#detail-favorite[aria-pressed="true"]').waitFor();
  await page.locator('#page-back').click();
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await selectFixture(page, replacement);
  await page.locator('#card-G1-01').getByText('替换后的测试标志', { exact: true }).waitFor();
  await page.locator('#card-G1-01').click();
  await page.locator('#detail-favorite[aria-pressed="true"]').waitFor();
  await page.reload();
  await page.locator('#card-G1-01').getByText('替换后的测试标志', { exact: true }).waitFor();
  await page.locator('#card-G1-01').click();
  await page.locator('#detail-favorite[aria-pressed="true"]').waitFor();
  await page.locator('#page-back').click();
  await page.getByRole('button', { name: '设置', exact: true }).click();
  await page.getByText(replacement.fileName, { exact: true }).waitFor();
});

test('unavailable catalog storage reports a nonpersistent import failure', async (t) => {
  const page = await openPage(t, { import: false, setup: () => {
    Object.defineProperty(window, 'indexedDB', { value: undefined });
  } });
  await page.getByText('无法读取本机资料。你可以重试或重新导入 HTML。').waitFor();
  await page.getByRole('button', { name: '重试读取本机资料' }).waitFor();
  await selectFixture(page);
  await page.getByText('导入失败。无法保存资料到手机。请确认本机存储可用后重试。').waitFor();
  assert.ok(await page.locator('#nav-practice').isDisabled());
  assert.ok(await page.locator('#nav-settings').isEnabled());
});

test('the local study file opens 226 signs and survives a reload', { skip: !process.env.HYSILENS_FULL_QA_HTML }, async (t) => {
  const page = await openPage(t, { import: false });
  await page.locator('#catalog-file').setInputFiles(process.env.HYSILENS_FULL_QA_HTML);
  await page.getByText('已导入 226 项标志。', { exact: true }).waitFor({ timeout: 30000 });
  await page.getByText('当前范围 · 60 项', { exact: true }).waitFor();
  assert.equal(await page.locator('.sign-card').count(), 60);
  const imageCount = await page.evaluate(() => new Promise((resolve, reject) => {
    const db = indexedDB.open('hysilens.catalog', 1);
    db.onerror = () => reject(db.error);
    db.onsuccess = () => {
      const request = db.result.transaction('catalogs').objectStore('catalogs').get('active');
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        resolve(request.result.items.reduce((size, item) => size + item.images.length, 0));
        db.result.close();
      };
    };
  }));
  assert.equal(imageCount, 228);
  await page.reload();
  await page.getByText('当前范围 · 60 项', { exact: true }).waitFor();

  await page.getByRole('button', { name: '新旧对照' }).click();
  await page.getByText('当前范围 · 47 组', { exact: true }).waitFor();
  assert.equal(await page.locator('.comparison-group [data-open-item]').count(), 94);
  const search = page.getByRole('searchbox', { name: '搜索标志' });
  await search.fill('G1-30');
  await page.getByText('当前范围 · 1 组', { exact: true }).waitFor();
  await search.fill('当心微波');
  await page.getByText('当前范围 · 1 组', { exact: true }).waitFor();
  const group = page.locator('.comparison-group');
  await group.getByText('当心非电离辐射', { exact: true }).waitFor();
  await group.getByText('当心微波', { exact: true }).waitFor();
  await group.locator('#card-E4-07').click();
  await page.getByRole('heading', { name: '当心微波', exact: true }).waitFor();
  const paired = page.getByRole('region', { name: '新旧图样对照' });
  await paired.getByText('GB/T 29481—2013 · E4-07', { exact: true }).waitFor();
  await paired.getByText('GB 2894—2025 · G1-30', { exact: true }).waitFor();
  await page.locator('#page-back').click();
  await page.getByRole('button', { name: '练习', exact: true }).click();
  await page.getByRole('button', { name: '选择题库', exact: true }).click();
  const options = page.getByRole('dialog');
  await options.getByRole('checkbox', { name: '核心', exact: true }).uncheck();
  await options.getByRole('checkbox', { name: '新旧对照', exact: true }).check();
  await options.getByText('可练 94 题', { exact: true }).waitFor();
  await options.getByRole('button', { name: '确定' }).click();
  await options.waitFor({ state: 'hidden' });
  await page.getByText('可练 94 题', { exact: true }).waitFor();
});
