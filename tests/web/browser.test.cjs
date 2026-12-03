'use strict';

const assert = require('node:assert/strict');
const { before, after, test } = require('node:test');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const { fixture } = require('./fixture.cjs');

const web = path.resolve(__dirname, '../../web');
const key = 'hysilens.fixture.v1';
const raster = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAACklEQVR4nGNgAAAAAgABSK+kcQAAAABJRU5ErkJggg==', 'base64');
const staticFiles = {
  '/': ['index.html', 'text/html; charset=utf-8'],
  '/style.css': ['style.css', 'text/css; charset=utf-8'],
  '/engine.js': ['engine.js', 'text/javascript; charset=utf-8'],
  '/app.js': ['app.js', 'text/javascript; charset=utf-8']
};
let server;
let browser;
let origin;

before(async () => {
  const data = fixture();
  const images = new Set(data.items.flatMap((item) => item.images.map((name) => '/' + name)));
  server = createServer((request, response) => {
    const url = new URL(request.url, 'http://127.0.0.1');
    const file = staticFiles[url.pathname];
    if (file) {
      response.writeHead(200, { 'Content-Type': file[1] });
      response.end(readFileSync(path.join(web, file[0])));
    } else if (url.pathname === '/data/signs.json') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify(data));
    } else if (url.pathname === '/app-version.json') {
      response.writeHead(200, { 'Content-Type': 'application/json' });
      response.end(JSON.stringify({ version: '0.1.0', versionCode: 1 }));
    } else if (images.has(url.pathname)) {
      response.writeHead(200, { 'Content-Type': 'image/png' });
      response.end(raster);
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
    if (requested.origin === origin) return route.continue();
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
  await page.getByText('当前范围 · 6 项', { exact: true }).waitFor();
  return page;
}

test('catalog details support zoom, source links, Android back, combined filters and readable narrow layout', async (t) => {
  const page = await openPage(t);
  assert.equal(await page.locator('.sign-card').count(), 6);
  await page.waitForFunction(() => document.querySelector('.sign-card img').naturalWidth > 0);
  await page.getByRole('button', { name: '资料说明' }).click();
  await page.getByText('资料版本 fixture · 应用 v0.1.0').waitFor();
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

test('read errors keep the previous persisted data intact and a write can be retried', async (t) => {
  const invalid = await openPage(t, { setup: () => { localStorage.setItem('hysilens.fixture.v1', '{invalid'); } });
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
