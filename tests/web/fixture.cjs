'use strict';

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
    images: Array.from({ length: imageCount }, (_, index) => `data/images/${id}-${index + 1}.png`)
  };
}

function fixture() {
  return {
    schemaVersion: 1,
    contentVersion: 'fixture',
    kind: 'fixture',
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

module.exports = { fixture };
