# OpenSpec 客户端与归档验收

2026-12-11 在本仓库的 WSL 检出验证。基线 Git 历史记录了 Codex 的协作入口，以及专门为 Antigravity 添加技能和工作流的提交 `bd5d0eb`。已有分支和标签中均未找到此前提交的 OpenSpec 文件。

## 新会话的入口

两端读同一检出中的 `.agents/skills/`、`openspec/specs/` 和 `openspec/changes/`。本机 OpenSpec 2.3.0 的 `spec-driven` 使用 proposal、design、specs、tasks 四类产物。项目的 `.agents/skills/.openspec-target` 记录 `antigravity` 和 `codex`。生成器实际生成 7 个技能：路由、探索、提案、更新、实施、同步规范、归档。严格校验由 `openspec validate` 执行。

Codex Desktop 在侧栏 Skills 选择 `openspec-propose`，Antigravity 可输入 `/openspec-propose`。直接说「请为【需求】建立 OpenSpec 提案，给我 change ID」也可以。换客户端后说「继续【原 change ID】，先读取上次的任务、审批和验证记录，再从第一个未完成项接手」。首次生成后重新打开客户端以刷新技能。[OpenSpec 支持的客户端](https://github.com/Fission-AI/OpenSpec/blob/v2.3.0/docs/supported-tools.md) · [Antigravity 工作区技能说明](https://antigravity.google/docs/skills/)

## 生成器实测

本次用独立的 XDG 配置、缓存和数据目录运行生成器。项目初始化命令为：

```bash
openspec init . --tools codex,antigravity --scope project --profile core --language zh-CN --no-animation
```

在旧工作流移除后的真实检出连续执行两次 `openspec update --force .`。每轮均识别和更新两个目标。对比 9 个技能 Markdown 文件及 1 个目标标记、`AGENTS.md`、`README.md`、`.codex/config.toml` 和 `openspec/config.yaml`，14 个文件每轮字节差异均为零。随后执行 `openspec update --dry-run --json`，changes、notes 和 failures 均为空。仓库专属约定在 AGENTS.md 和 OpenSpec 项目配置中维护。

## 隔离演练与交接

演练只使用一个合成命令行程序和 `indicate-ready` 变更。程序原有 `--version`，新增 `--ready` 后应该输出 `ready`。样例没有使用产品代码、题库或用户会话。

| 阶段 | 实测结果 |
| --- | --- |
| 提案 | 先用 `openspec new change indicate-ready` 建立 ID，按四份 `openspec instructions <artifact> --change indicate-ready` 填写产物。正式规范当时只有“显示版本”。原程序对新增参数返回退出码 2。 |
| 工作区交接 | 本次 Codex 会话和另一个隔离的 shell 以不同绝对路径打开同一练习项目。两边使用同 ID 的 `status` 和 `instructions apply`，逐项比对四份上下文文件、阶段、任务行号和说明，均指向同一条未完成任务（ready，0/1）。 |
| 实施和回读 | 第二个环境按照返回的任务路径实现 `--ready`，核对新参数、原有版本和未知参数退出码，再勾选任务。回到原会话重新读取，两边均为 all_done，1/1。 |
| 验证与归档 | `openspec validate --all --strict --no-interactive` 通过 2 项（变更和正式规范）。执行 `openspec archive indicate-ready -y` 后，正式规范从 1 条变为 2 条，新增场景在正式正文可查，旧条款逐字保留。两边可读同一正式文件；活动目录已移走，`list --archived` 列出日期归档。归档后全量和 `--archived` 严格校验分别通过 1 项。 |

**客户端实测范围。** 使用官方发布清单 SHA-512 核验过的 Antigravity CLI 1.5.29，在仅挂载合成仓库的环境调用 `/openspec-apply-change indicate-ready`。文件打开事件确认它发现并读取了全部 7 个项目技能。独立 CLI 要求交互式 OAuth。在同一合成项目下保留当前 WSL 用户的默认 HOME 和环境，运行原生命令 `agy usage --json` 也返回退出码 1 并提示先登录，未取得模型对该任务的回复。已安装的 Antigravity Desktop 后端版本为 2.39.0，其原生 agentapi 在当前 Codex 会话缺少宿主提供的连接地址。上述双向状态和文件更新验证的是两端共用的磁盘与 CLI 合约。登录后的 Antigravity 界面实际续办和两个桌面客户端菜单中的点击效果仍待人工观察。

## 复核现有 change

在两个客户端打开相同项目或包含同一变更的检出。将 `id` 设为活动 change 的名称，分别运行以下命令。两台机器的绝对路径可以不同，应核对 change ID、产物内容、未完成任务及其状态。

```bash
openspec status --change "$id" --json
openspec instructions apply --change "$id" --json
openspec validate "$id" --strict --no-interactive
```

在第二端完成一个任务并更新对应勾选项，第一端重新执行 `instructions apply` 即可读到进度。正式任务按[项目开发流程](README.md)归档并核验受影响的正式规范。
