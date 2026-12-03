'use strict';

const { createHash } = require('node:crypto');
const { deflateSync } = require('node:zlib');

function pngChunk(name, data) {
  const payload = Buffer.concat([Buffer.from(name, 'ascii'), data]);
  let crc = 0xffffffff;
  for (const byte of payload) {
    crc ^= byte;
    for (let bit = 0; bit < 8; bit += 1) {
      crc = (crc >>> 1) ^ (crc & 1 ? 0xedb88320 : 0);
    }
  }
  const chunk = Buffer.alloc(payload.length + 8);
  chunk.writeUInt32BE(data.length);
  payload.copy(chunk, 4);
  chunk.writeUInt32BE((crc ^ 0xffffffff) >>> 0, chunk.length - 4);
  return chunk;
}

function png(id, index) {
  const header = Buffer.from('00000001000000010806000000', 'hex');
  const color = createHash('sha256').update(`${id}-${index}`).digest();
  const pixel = deflateSync(Buffer.from([0, color[0], color[1], color[2], 255]));
  const bytes = Buffer.concat([
    Buffer.from('89504e470d0a1a0a', 'hex'), pngChunk('IHDR', header),
    pngChunk('IDAT', pixel), pngChunk('IEND', Buffer.alloc(0))
  ]);
  return 'data:image/png;base64,' + bytes.toString('base64');
}

function sign(id, name, category, priority, flags = [], links = [], imageCount = 1) {
  return {
    id, name, category, priority, flags, links,
    code: id.slice(1),
    source: { G: '测试通用标准 2025', E: '测试电气标准 2013', F: '测试检修示意' }[id[0]],
    printed: 1,
    page: 2,
    ref: '合成测试资料 · ' + id,
    purpose: '用于验证测试流程',
    place: '仅限测试样例',
    oral: '这是测试条目。' + name,
    basis: '合成测试记录',
    note: '',
    images: Array.from({ length: imageCount }, (_, index) => png(id, index))
  };
}

function fixture() {
  return {
    schemaVersion: 1,
    fileName: '测试学习资料.html',
    items: [
      sign('G1-01', '测试警告甲', '警告', '核心'),
      sign('G1-07', '测试警告乙', '警告', '核心', ['新增', '图样修改'], ['E4-02']),
      sign('G2-08', '测试禁止甲', '禁止', '核心', ['名称变更']),
      sign('G3-01', '测试指令甲', '指令', '核心'),
      sign('G4-01', '测试提示甲', '提示', '核心', [], [], 2),
      sign('F-01', '测试检修甲', '禁止', '核心'),
      sign('G2-09', '测试禁止乙', '禁止', '重点'),
      sign('G1-05', '测试警告丙', '警告', '扩展', ['图样修改']),
      sign('E4-02', '测试对照甲', '警告', '对照', [], ['G1-07'])
    ]
  };
}

function fixtureHTML(data = fixture()) {
  const entries = JSON.stringify(data.items).replace(/<\//g, '<\\/');
  return `<!doctype html><html><body>
    <img src="https://example.invalid/fixture-only.png" alt="">
    <script>const DATA = ${entries}; window.importedScriptRan = true;</script>
  </body></html>`;
}

module.exports = { fixture, fixtureHTML };
