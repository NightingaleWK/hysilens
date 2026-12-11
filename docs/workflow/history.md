# Trellis 历史与恢复索引

## 迁移时的快照

2026-12-11，从本机 `main` 创建迁移分支 `codex/openspec-migration`。基线是 Git SHA-256 提交 `bd5d0ebaa7bbf88c51b94b4f27261a9f9629204f3885d0c243049071f5b6faf5`，本地标签 `local/before-openspec-20261211` 固定该对象。开始时无暂存、已跟踪修改、普通未跟踪文件或 stash。已检查可达 Git 引用的路径和提交内容；首次 OpenSpec 规范从本次建立。原项目使用 Trellis 0.6.17。

**在办任务为零。** 原任务列表和本机任务指针均为空，9 个 task.json 全部位于 archive 且状态为 completed。可用 `openspec list` 查看迁移后新增的在办工作。旧任务的原始勾选、父子关系、审批和备注从基线原文读取。

## 旧路径 → 当前去处

| 旧路径（均相对于仓库根） | 去处和理由 |
| --- | --- |
| `.trellis/spec/frontend/offline-study-app.md` | [导入](../../openspec/specs/catalog-import/spec.md)、[图册](../../openspec/specs/catalog-browsing/spec.md)、[练习与复习](../../openspec/specs/practice-review/spec.md)、[移动端交互](../../openspec/specs/mobile-study-shell/spec.md)。工程 API 在[开发指南](engineering/development.md)，旧版差异见[逐项比对](product-semantics.md)。 |
| `.trellis/spec/backend/android-build-release.md` | [移动端交互](../../openspec/specs/mobile-study-shell/spec.md)、[公开交付](../../openspec/specs/android-release/spec.md)、[本地体验](../../openspec/specs/preview-delivery/spec.md)。构建、设备用例及版本规则差异见 [Android 工程指南](engineering/android-build.md)。 |
| `.trellis/spec/frontend/{index,component-guidelines,directory-structure,hook-guidelines,quality-guidelines,state-management,type-safety}.md` | 索引及待填模板。项目现有约定进入[开发指南](engineering/development.md)，原占位建议留在基线。 |
| `.trellis/spec/backend/{index,database-guidelines,directory-structure,error-handling,logging-guidelines,quality-guidelines}.md` | 索引及待填模板。项目使用本机 Web 存储，真实持久化与恢复规则分别收入导入和练习规范。 |
| `.trellis/spec/guides/{index,code-reuse-thinking-guide,cross-layer-thinking-guide}.md` | 适用的搜索复用、跨层追踪及验收方法见[开发指南](engineering/development.md)；通用模板留在基线。 |
| `.trellis/tasks/archive/2026-12/<任务>/` | 下表按原名检索。59 份任务文件均可用固定提交和原路径取回，包括任务元数据、提案、研究、实施及验证、JSONL 上下文。 |
| `.trellis/workspace/index.md`、`.trellis/workspace/NightingaleWK/{index,journal-1}.md` | 3 份原始索引与日志按基线读取；journal-1.md 保留 6 次开发会话摘要，带相关提交及各次验收。 |
| `AGENTS.md`、`README.md`、`.trellis/{workflow.md,config.yaml}` | 新会话从 [AGENTS](../../AGENTS.md)、[开发流程](README.md) 与 [OpenSpec 配置](../../openspec/config.yaml) 开始。 |
| `.agents/skills/trellis-*`、`.agent/skills/trellis-*`、`.agent/workflows/{start,continue,finish-work}.md` | 由项目级 OpenSpec 技能、显式 change ID 和归档流程接管。旧客户端文件按基线取回。 |
| `.codex/{agents/trellis-*,hooks.json,hooks/*.py}`、`.trellis/{agents,scripts}/` | 退役旧任务指针、上下文注入、Python 任务和日志工具。新会话从共享规格与 change 目录读取。 |
| `.codex/config.toml`、`.gitattributes` | 保留 Codex 的项目文档识别与代理深度；Git 原文件只含针对旧日志的 union merge 规则，与日志一同归档。 |
| `.trellis/{.version,.template-hashes.json,.gitignore}` | Trellis 生成器和忽略规则随基线保存。本机开发者与 runtime 信息另有私有备份。 |

### 已归档的任务

在路径 `.trellis/tasks/archive/2026-12/` 后接下列目录名。优先查表中所列文件，也可以列出该任务的全部附件。

| 原目录 | 内容及验收记录 |
| --- | --- |
| `00-bootstrap-guidelines` | 初始化规范。prd.md 的 Archive note 记录用户同意在通用模板尚未填完时归档，原状态保留。 |
| `12-03-android-safety-signs-app` | 首版应用。public-import.md、research/、verification.md 记录题库重建来源、公开导入、设备与发布验收。 |
| `12-03-private-study-bank` | 本机内置题库。research/bundled-study-bank.md 与 verification.md 保留 HTML 哈希和本机签名覆盖验收。 |
| `12-04-study-experience` | 下列三个子任务的父任务。research/baseline.md 与 verification.md 记录完整资料计数和联合验收。 |
| `12-04-appearance-navigation` | 外观、关于与底栏。独立 prd/design/implement，联合验收见父任务。 |
| `12-04-practice-review` | 选题、题本与复习。独立 prd/design/implement，联合验收见父任务。 |
| `12-04-sign-comparison` | 图册新旧版本对照。独立 prd/design/implement，联合验收见父任务。 |
| `12-04-study-navigation-polish` | 四栏导航、详情翻题和单行操作。verification.md 记录窄屏、字号和 Android 11 回归。 |
| `12-04-mit-project-link` | 许可证与设置页外链。verification.md 记录旧体验包 1001 以及成品摘要。 |

```bash
baseline=bd5d0ebaa7bbf88c51b94b4f27261a9f9629204f3885d0c243049071f5b6faf5
git ls-tree -r --name-only "$baseline" .trellis/tasks/archive/2026-12
git show "$baseline:.trellis/tasks/archive/2026-12/12-04-mit-project-link/verification.md"
git show "$baseline:.trellis/workspace/NightingaleWK/journal-1.md"
```

## 本机资料与访问范围

本机私有保全目录为 `~/.local/state/hysilens-migration/bd5d0eb/`（0700）。包、清单及索引均为 0600，保留原来的目录权限和文件内容。迁移只在项目文档中登记资料种类和恢复途径。备份和原件均留在本机。

| 资料 | 保全位置及恢复范围 |
| --- | --- |
| 固定提交、全部可达祖先及原路径 | `baseline.bundle`。包含迁移前标签，即使本地分支以后移动，仍可用下节命令恢复。 |
| 已忽略的重要文件 | `project-local.tar` 以仓库相对路径保存 `.reference/`（两份原始标准 PDF、重建代码/HTML、截图和早期验收）、`dist/` 的全部旧包与账本、`web/data/`、`.web-content.lock`、`.trellis/.developer` 和 `.trellis/.runtime/`。顶层有完整 tar 文件表及迁移前 ignored 路径清单。原 `.codex-attachments/` 路径不存在。 |
| 历史对话和客户端附件 | `client-evidence.tar` 以本机用户主目录为相对根，收存此仓库 25 份归档 Codex JSONL.zst、历史用户消息引用的 6 份实际 PNG、1 份 Antigravity 会话库及其附件目录和注释。私有 `thread-index.json` 关联线程 ID、源路径和历史 PR 引用。原始对话保留在各客户端；当前迁移会话继续由客户端记录。 |
| 本机设备验收材料 | 同一私有包还保存 `~/.cache/hysilens-android/` 下三个历史验收目录的顶层脚本、日志、成品等文件和两份模拟器日志。完整 SDK、AVD 和设备状态保留在原位置。所有实际收存路径见 `client-evidence-paths.txt`。 |
| 体验签名 | 本机实际用于体验构建的 Android 用户目录是 `~/.cache/hysilens-android/user/`，其证书与已交付的 1001 匹配。保留这个原目录，清理 SDK 或 Gradle 缓存时须避开它。 |
| 正式签名和登录资料 | 继续使用 `~/.local/share/hysilens/` 下的原受限目录与本机已有签名配置。迁移不复制密钥、登录状态或改动权限。 |
| 可再生依赖与输出 | Gradle、node_modules、Python 缓存和中间构建输出由原工具维护，迁移前的路径清单保存在私有目录。 |
| 未取得的历史交付件 | 首版原会话提到的图册 PDF 与原始学习 HTML 没有经过验证的原文件字节。现存的两份标准 PDF、恢复版 HTML、生成脚本和验收证据各自保全。 |

抽取校验已将恢复版 HTML、2013 年标准 PDF 和一张历史 PNG 分别从备份取到新的私有目录。HTML 为 8,662,484 字节，摘要 `6153b35942a6187c641ed64d4cc9ca03f57be2952990deff27bccdb99b0e8ae2`；PDF 为 5,518,388 字节，摘要 `322fa69655b9d1e7726cb63d6503e11860ea066d783f5b2866a5107a734e9590`。两份摘要与旧验收一致。PNG 与客户端原件逐字节一致，现测摘要 `e87c0a1b0fe9ad294d30441a54b16b277e7767d12c235262ef858cae6dd91bf0`。

## 回退和单文件恢复

当前迁移留在本地分支。需要查看旧工作方式时，从私有备份恢复到**新目录**即可，当前 checkout、体验包和后来修改可继续保留。以下命令适用于本机 WSL 的 SHA-256 Git。

```bash
umask 077
vault="$HOME/.local/state/hysilens-migration/bd5d0eb"
(cd "$vault" && sha256sum -c SHA256SUMS)
old_tree="$(mktemp -d)"
git init -q --object-format=sha256 "$old_tree"
git -C "$old_tree" fetch "$vault/baseline.bundle" refs/tags/local/before-openspec-20261211
git -C "$old_tree" switch --detach FETCH_HEAD
git -C "$old_tree" rev-parse HEAD
tar -xpf "$vault/project-local.tar" -C "$old_tree" .trellis/.developer .trellis/.runtime
(cd "$old_tree" && python3 .trellis/scripts/task.py list)
```

需要单个原件时，先用 `tar -tf` 查名，再解到一个空的私有目录。两份私有 tar 的相对根不同，请按上表选包。比如取出学习 HTML：

```bash
recovered="$(mktemp -d)"
study='.reference/reconstruction/低压电工安全标志_离线背诵与抽考.html'
tar -xpf "$vault/project-local.tar" -C "$recovered" "$study"
sha256sum "$recovered/$study"
```

如决定在已有分支撤销迁移，先检查 `git status --short` 并保全后来工作，在干净的独立分支用 `git revert <迁移提交>` 生成反向提交。使用本机原 Trellis 身份时，从空目录核对后取回上面的两个本机路径。保留现有 dist 账本及后来分配的体验号。整个基线可从本地标签或 bundle 重建；无须改写历史。
