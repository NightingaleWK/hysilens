# 本地验收记录（2026-12-11）

| 检查 | 证据及结果 |
| --- | --- |
| 状态与基线 | 单一工作树，Git 对象格式 sha256，main 与本地 origin/main 同指 bd5d0eb。原开发者的任务列表为空。9 个 completed 元数据、59 份任务文件、6 段日志按历史索引保留。 |
| 历史恢复 | 以私有 bundle 在空目录重建 SHA-256 仓库，检出完整基线，恢复原 Trellis 开发者及 runtime 后运行 task.py list，得到 0 项。原规范、MIT 项目链接任务的验收原文与日志均逐字节一致；原有 1001 APK 对得上历史 SHA-256。另从私有 tar 抽出两份资料和一张截图，校验见历史索引。 |
| 规范与审批 | 迁移 change 具有四类产物，strict 校验通过。6 项能力都先与旧规范、近期任务、实现和测试核对；导入上限按用户裁决写入。正式 versionCode 的人工加一规则比当前工具“严格递增”的检查更严，两者分别记录。 |
| 工作流 | 隔离演练用同一 ID 完成提案、实施和测试、归档；旧正式条款保留，新增条款可从归档后的正式规范读取。Codex / Antigravity 的入口、可验证的交接范围、两轮更新及限制见 docs/workflow/client-verification.md。 |
| 项目验证 | 完整资料核对 226 项。Python 内容测试 3/3、发布测试 9/9；Node 引擎及导入测试 18/18；Chromium 浏览器 17/17，包括实际完整题库。JavaScript 语法、版本检查、Android lintDebug、默认 assembleDebug 通过。 |
| 本地体验包 | v0.2.0-preview.1002 已验调试包名、原签名、版本、API 26/36、权限、五个 Web 文件、LICENSE、完整 HTML 原字节及版本资产。取出 APK 实际资产，以干净存储从应用源在 Chromium 启动，图册核心 60 项、全部 226 项。随后重建默认 APK，资产清单无内置题库。候选 APK SHA-256 为 `a5d8f4c0a884a9ea4beb6aad31dc250907688425863452803cd4fd4e2d7d64f4`。交付时从最终提交重建，与已验文件对比，实际提交、编号及摘要可查本机 dist/preview-builds.jsonl。 |

在实际仓库执行 `openspec archive migrate-to-openspec --yes` 创建 6 份正式规范，新增 21 条 Requirement、49 个 Scenario。已将归档后的 Purpose、条款和场景与审核的正文逐字比对。全量严格校验 6/6，归档严格校验 1/1，活动列表为空。CLI 对一次导入超过 10 项给出非阻断的规模提示。

迁移范围内的应用源、Android 配置、构建/发布脚本、测试、依赖锁文件、版本号和发布工作流相对基线一致。公开发布、远端 CI、历史真机验收和登录后的桌面操作按各自证据区分；旧版本的设备结果保留在原验收文件中。
