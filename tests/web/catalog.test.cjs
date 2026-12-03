'use strict';

const assert = require('node:assert/strict');
const test = require('node:test');
const { parseHTML, ImportError } = require('../../web/catalog.js');
const { fixture, fixtureHTML } = require('./fixture.cjs');

test('extracts a nested JSON array with quoted brackets without running provided HTML or script', () => {
  const data = fixture();
  const sign = data.items[0];
  sign.note = '说明 ] [ "引号" <内容> \\\\ <script> <' + '/script>';
  sign.unused = '<p>unused metadata</p>';
  const loaded = parseHTML(fixtureHTML(data), data.fileName);
  assert.equal(loaded.fileName, data.fileName);
  assert.equal(loaded.items.length, 9);
  assert.equal(loaded.byId[sign.id].note, sign.note);
  assert.equal('unused' in loaded.byId[sign.id], false);
  assert.equal(global.importedScriptRan, undefined);
});

test('requires one complete literal and ignores HTML comments and external scripts', () => {
  const data = fixture();
  const payload = JSON.stringify(data.items);
  const input = [
    `<!-- <script>const DATA = ${payload};</script> -->`,
    `<script src="https://example.invalid/app.js">const DATA = ${payload};</script>`,
    `<script>const DATA = ${payload}.slice();</script>`,
    `<script>const DATA = ${payload.slice(0, -1)};</script>`,
    '<script>const DATA = fetch("/signs.json");</script>',
    '<script>const DATA = [];</script>',
    '<script>'.repeat(20000),
    fixtureHTML(data) + fixtureHTML(data)
  ];
  for (const html of input) assert.throws(() => parseHTML(html, data.fileName), ImportError);
  assert.equal(parseHTML(`<script type="text/javascript">const DATA = ${payload} ;</script>`, data.fileName).items.length, 9);
});

test('a malformed imported record fails schema validation before it can be saved', () => {
  const data = fixture();
  data.items[0].images[0] = 'https://example.invalid/sign.png';
  assert.throws(() => parseHTML(fixtureHTML(data), data.fileName), /内嵌图样有误/);
  assert.throws(() => parseHTML(fixtureHTML(), 'wrong.pdf'), ImportError);
});
