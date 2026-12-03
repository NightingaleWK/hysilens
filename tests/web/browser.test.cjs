'use strict';

const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { fixture, fixtureHTML } = require('./fixture.cjs');

const web = path.resolve(__dirname, '../../web');
const key = 'hysilens.study.v1';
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
    await page.getByText('当前范围 · 6 项', { exact: true }).waitFor();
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

test('a packaged bank opens the catalog and saved imports take priority on reload', async (t) => {
  const bundled = fixture();
  bundled.items[0].name = '内置测试标志';
  const page = await openPage(t, { bundledHTML: fixtureHTML(bundled) });
  await page.locator('#card-G1-01').getByText('内置测试标志', { exact: true }).waitFor();
  assert.equal(await page.getByRole('heading', { name: '导入学习资料' }).count(), 0);
  assert.equal(await page.evaluate(() => window.importedScriptRan), undefined);
  assert.equal(await page.evaluate(() => window.HysilensCatalog.load()), null);

  await page.locator('#card-G1-01').click();
  await page.getByRole('button', { name: '加入错题', exact: true }).click();
  await page.reload();
  await page.locator('#card-G1-01').getByText('待复习', { exact: true }).waitFor();
  await page.getByRole('button', { name: '资料说明' }).click();
  await page.getByRole('dialog').getByText('内置学习资料.html', { exact: true }).waitFor();
  await selectFixture(page);
  await page.locator('#card-G1-01').getByText('测试警告甲', { exact: true }).waitFor();
  await page.reload();
  await page.locator('#card-G1-01').getByText('测试警告甲', { exact: true }).waitFor();
  await page.locator('#card-G1-01').getByText('待复习', { exact: true }).waitFor();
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
  await page.getByRole('button', { name: '资料说明' }).click();
  await selectFixture(page, imported);
  await page.locator('#card-G1-71').click();
  await page.getByRole('button', { name: '加入错题', exact: true }).click();
  const snapshot = await page.evaluate((value) => localStorage.getItem(value), key);
  assert.equal(JSON.parse(snapshot).marks['G1-71'], 'wrong');

  await page.evaluate(() => { sessionStorage.setItem('testFailCatalogLookup', '1'); });
  await page.reload();
  await page.getByText('无法读取本机资料。你可以重试或重新导入 HTML。').waitFor();
  assert.equal(await page.locator('.sign-card').count(), 0);
  assert.equal(await page.evaluate((value) => localStorage.getItem(value), key), snapshot);

  await page.evaluate(() => { sessionStorage.removeItem('testFailCatalogLookup'); });
  await page.getByRole('button', { name: '重试读取本机资料' }).click();
  await page.locator('#card-G1-71').getByText('待复习', { exact: true }).waitFor();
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
  const page = await openPage(t);
  assert.equal(await page.locator('.sign-card').count(), 6);
  await page.waitForFunction(() => document.querySelector('.sign-card img').naturalWidth > 0);
  await page.getByRole('button', { name: '资料说明' }).click();
  await page.getByText('应用 v0.1.0', { exact: true }).waitFor();
  await page.getByText('测试学习资料.html', { exact: true }).waitFor();
  await page.getByRole('button', { name: '关闭', exact: true }).click();

  await page.locator('#card-G1-07').click();
  await page.getByRole('heading', { name: '测试警告乙' }).waitFor();
  await page.getByRole('button', { name: '放大测试警告乙图样 1' }).click();
  await page.getByRole('dialog').getByRole('heading', { name: '测试警告乙' }).waitFor();
  assert.equal(await page.evaluate(() => window.hysilensBack()), true);
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
  await page.locator('#related-E4-02').click();
  await page.getByRole('heading', { name: '测试对照甲', exact: true }).waitFor();
  assert.equal(await page.evaluate(() => window.hysilensBack()), true);
  await page.getByRole('heading', { name: '测试警告乙', exact: true }).waitFor();
  await page.waitForFunction(() => document.activeElement.id === 'related-E4-02');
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
  assert.equal(await page.locator('.sign-card').getAttribute('id'), 'card-E4-02');
  await page.getByRole('button', { name: '新版专题' }).click();
  await page.getByText('当前范围 · 3 项', { exact: true }).waitFor();

  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth));
  await page.getByRole('button', { name: '筛选' }).click();
  assert.ok(await page.getByRole('dialog').isVisible());
  await page.getByRole('button', { name: '应用筛选' }).click();
  await page.getByRole('dialog').waitFor({ state: 'hidden' });
});

test('five-question run keeps the exact queue across reload and supports marking, results and review', async (t) => {
  const page = await openPage(t);
  await page.getByRole('button', { name: '练习', exact: true }).click();
  await page.getByRole('button', { name: '随机抽考', exact: true }).click();
  await page.getByText('第 1 / 5 题', { exact: true }).waitFor();
  assert.equal(await page.locator('#revealed-answer').count(), 0);
  assert.equal(await page.locator('#grade-wrong').count(), 0);
  assert.match(await page.locator('.question-card img').first().getAttribute('alt'), /^题面图样/);
  const first = await page.locator('.question-card img').first().getAttribute('src');
  await page.getByRole('button', { name: '显示答案', exact: true }).click();
  await page.getByRole('heading', { name: '口述答案', exact: true }).waitFor();
  await page.getByRole('button', { name: '答错', exact: true }).click();
  await page.getByText('第 2 / 5 题', { exact: true }).waitFor();
  const second = await page.locator('.question-card img').first().getAttribute('src');
  assert.notEqual(second, first);
  await page.reload();
  await page.getByText('第 2 / 5 题', { exact: true }).waitFor();
  assert.equal(await page.locator('.question-card img').first().getAttribute('src'), second);
  assert.equal(await page.locator('#revealed-answer').count(), 0);

  for (let question = 2; question <= 5; question += 1) {
    await page.getByText(`第 ${question} / 5 题`, { exact: true }).waitFor();
    await page.getByRole('button', { name: '显示答案', exact: true }).click();
    await page.getByRole('button', { name: '答对', exact: true }).click();
  }
  await page.getByRole('heading', { name: '本轮结果' }).waitFor();
  assert.equal((await page.locator('.score').textContent()).trim(), '4 / 5');
  await page.getByRole('button', { name: '复习错题', exact: true }).click();
  await page.getByText('第 1 / 1 题', { exact: true }).waitFor();
  assert.equal(await page.locator('.question-card img').first().getAttribute('src'), first);
  await page.getByRole('button', { name: '显示答案', exact: true }).click();
  await page.getByRole('button', { name: '答对', exact: true }).click();
  await page.getByRole('button', { name: '错题', exact: true }).click();
  await page.getByText('暂无错题。').waitFor();
});

test('progress read errors retain the persisted data and a write can be retried', async (t) => {
  const invalid = await openPage(t, { setup: () => { localStorage.setItem('hysilens.study.v1', '{invalid'); } });
  await invalid.getByText('本机记录无法读取，本次进度暂存在页面中。').waitFor();
  await invalid.locator('#card-G1-01').click();
  await invalid.getByRole('button', { name: '加入错题', exact: true }).click();
  assert.equal(await invalid.evaluate((value) => localStorage.getItem(value), key), '{invalid');

  const page = await openPage(t, { setup: () => {
    const original = Storage.prototype.setItem;
    Storage.prototype.setItem = function (storageKey, value) {
      if (window.testWriteFails) throw new Error('fixture storage write failure');
      original.call(this, storageKey, value);
    };
  } });
  await page.evaluate(() => { window.testWriteFails = true; });
  await page.locator('#card-G1-01').click();
  await page.getByRole('button', { name: '加入错题', exact: true }).click();
  await page.getByText('本次进度尚未保存到手机。').waitFor();
  await page.evaluate(() => { window.testWriteFails = false; });
  await page.getByRole('button', { name: '重试保存' }).click();
  await page.getByText('本次进度尚未保存到手机。').waitFor({ state: 'hidden' });
  await page.reload();
  await page.getByRole('button', { name: '错题', exact: true }).click();
  await page.getByText('1 项待复习').waitFor();
});

test('first-run chooser, bad file and cancellation leave the import usable', async (t) => {
  const page = await openPage(t, { import: false });
  assert.equal(await page.locator('#tab-bar').isVisible(), false);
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
  await page.getByRole('button', { name: '加入错题', exact: true }).click();
  await page.getByRole('button', { name: '资料说明' }).click();
  const replacement = fixture();
  replacement.fileName = '另一份学习资料.html';
  replacement.items[0].name = '替换后的测试标志';

  await page.evaluate(() => { window.testFailRead = true; });
  await selectFixture(page, replacement);
  await page.getByRole('dialog').getByText('导入失败。读取文件失败，请重新选择。', { exact: true }).waitFor();
  await page.evaluate(() => { window.testFailRead = false; });
  const broken = fixture();
  broken.items[0].images[0] = 'data:image/png;base64,iVBORw0KGgo=';
  await selectFixture(page, broken);
  await page.getByRole('dialog').getByText('导入失败。内嵌 JPEG 或 PNG 图样无法打开。', { exact: true }).waitFor();

  const cancel = page.waitForEvent('filechooser');
  await page.getByRole('button', { name: '导入 HTML', exact: true }).click();
  await (await cancel).setFiles([]);
  await page.getByRole('dialog').getByText('测试学习资料.html', { exact: true }).waitFor();

  await page.evaluate(() => { window.testAbortCatalog = true; });
  await selectFixture(page, replacement);
  await page.getByRole('dialog').getByText('导入失败。无法保存资料到手机。请确认本机存储可用后重试。', { exact: true }).waitFor();
  await page.reload();
  await page.locator('#card-G1-01').getByText('测试警告甲', { exact: true }).waitFor();
  await page.locator('#card-G1-01').getByText('待复习', { exact: true }).waitFor();
  await page.getByRole('button', { name: '资料说明' }).click();
  await selectFixture(page, replacement);
  await page.locator('#card-G1-01').getByText('替换后的测试标志', { exact: true }).waitFor();
  await page.locator('#card-G1-01').getByText('待复习', { exact: true }).waitFor();
  await page.reload();
  await page.locator('#card-G1-01').getByText('替换后的测试标志', { exact: true }).waitFor();
  await page.locator('#card-G1-01').getByText('待复习', { exact: true }).waitFor();
  await page.getByRole('button', { name: '资料说明' }).click();
  await page.getByRole('dialog').getByText(replacement.fileName, { exact: true }).waitFor();
});

test('unavailable catalog storage reports a nonpersistent import failure', async (t) => {
  const page = await openPage(t, { import: false, setup: () => {
    Object.defineProperty(window, 'indexedDB', { value: undefined });
  } });
  await page.getByText('无法读取本机资料。你可以重试或重新导入 HTML。').waitFor();
  await page.getByRole('button', { name: '重试读取本机资料' }).waitFor();
  await selectFixture(page);
  await page.getByText('导入失败。无法保存资料到手机。请确认本机存储可用后重试。').waitFor();
  assert.equal(await page.locator('#tab-bar').isVisible(), false);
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
});
