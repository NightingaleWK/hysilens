# 用 OpenSpec 开发 Hysilens

在 Codex Desktop 或 Antigravity 中打开本仓库。直接描述需求即可，例如「设置页增加按题库查看进度，请先给我 OpenSpec 提案」。若已讨论过，给出 change ID，例如「继续 `show-bank-progress`，从上次验证失败的任务开始」。同一个 checkout 或同步了该 change 的分支可以跨客户端续办。

| 工作 | 从哪里开始 | 完成条件 |
| --- | --- | --- |
| 了解现状 | [项目说明](../../README.md)、[正式规范](../../openspec/specs)、[工程指南](engineering/development.md) | 找到对应能力并读完整场景。用 `openspec list --specs` 列出能力。 |
| 新提案 | Codex 选 `openspec-propose` 技能，Antigravity 用 `/openspec-propose`，或直接说明目的 | 在 `openspec/changes/<id>/` 记录 proposal、设计、受影响规范差量和 tasks。保留已授权事项、未决问题与实施范围。 |
| 接手和实施 | 先 `openspec list`；用 `openspec-apply-change` 指定原 ID，或请客户端继续这项 change | 读同一目录的任务、审批和证据，按完成进度接着做。有阻塞时写下条件、下次操作和已有证据。修订提案用 `openspec-update-change`。 |
| 验证 | `openspec validate <id> --strict`，再运行受影响的 Python、Node、Chromium 和 Android 检查 | 逐项核对 Requirement / Scenario 与实现。记录命令、输入、结果、例外和待确认项。每次实施改动须用最终改动验包并交付本机完整题库体验 APK。 |
| 归档 | `openspec-archive-change` 指定同一 ID | 核对 tasks、差量、批准范围与验收记录。完成后查看 `openspec/changes/archive/`，用 `openspec show <能力> --type spec` 核对正式正文，并再做全量严格校验。 |

在仓库根目录也可以用以下 CLI 查询状态。设置 `id` 为实际 change ID。

```bash
openspec --version
openspec list --json
openspec status --change "$id"
openspec instructions apply --change "$id" --json
openspec validate --all --strict
```

本机实测 OpenSpec 2.3.0，schema 为 `spec-driven`。项目级技能由生成器维护；项目专属规则放在本页、AGENTS.md 及 `openspec/config.yaml`。项目无需用户级 hooks。首次配置和双客户端交接证据见 [客户端验收](client-verification.md)。

常规 CI 使用自制资料。完整题库、截图、原始会话和体验 APK 仅在本机核验，公开发布按 [发布手册](../releases/publishing.md) 办理。迁移前已完成的工作与收存原件见 [历史索引](history.md)，产品取舍见 [语义核对](product-semantics.md)。
