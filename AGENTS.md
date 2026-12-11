# Hysilens 开发约定

本仓库用 OpenSpec 管理需求。新会话先读 [项目说明](README.md)、[正式规范](openspec/specs) 和 [开发流程](docs/workflow/README.md)。在仓库根运行 `openspec list` 查看在办 change；用户给了 ID，就读取 `openspec/changes/<id>/` 的提案、设计、规范差量、任务和验证记录，按同一 ID 续接。

新需求先用 `openspec-propose` 建提案。记录用户已经授权的范围和仍需裁决的问题，按批准范围实施。核对受影响场景、执行相关项目测试和 OpenSpec 严格校验，再归档并检查正式规范。共享开发通过分支和 PR 合入 main。推送、部署和正式发布沿用各自的授权边界。

## 实施任务的体验交付

每次完成本仓库的实施或修改任务，用最终改动构建并验证一份内置完整题库的体验 APK。体验包存放在本机 `dist/`，用于用户验收。向用户报告任务完成时，同时附上可打开的 APK 链接和体验构建号。

正式发布按用户明确要求安排。正式版本、体验构建号、APK 命名及验包规则见 [Android 构建指南](docs/workflow/engineering/android-build.md) 和 [体验交付规范](openspec/specs/preview-delivery/spec.md)。
