# 迁移 Hysilens 开发流程

## Why

旧流程的产品合同、工程方法、验收证据和客户端入口分散在 Trellis 目录与本机资料中。用户要求今后的需求用 OpenSpec 提案、续办、验证和归档，同时保留可恢复的旧基线。

## What Changes

- 依据当前实现、测试、近期任务和用户决定建立正式行为基线。
- 切换 Codex、Antigravity 及仓库文档入口。记录原路径、审批状态、私有保全和回退步骤。
- 用真实工具在隔离目录完成生命周期、跨客户端接手、两次更新与回退验证，并在本机构建完整题库体验包。

## Capabilities

### New Capabilities

- `catalog-import`、`catalog-browsing`：本地资料导入、保存、匹配和图册浏览。
- `practice-review`、`mobile-study-shell`：练习、复习、学习进度、离线外壳及其权限。
- `android-release`、`preview-delivery`：公开交付与本机体验包的不同授权、身份和验收条件。

### Modified Capabilities

首次导入本仓库的 OpenSpec 正式规范。

## Impact

变更范围为协作工具、规范和文档。应用代码、公开发布流程、版本文件、签名材料及现有用户学习记录沿用当前基线。
