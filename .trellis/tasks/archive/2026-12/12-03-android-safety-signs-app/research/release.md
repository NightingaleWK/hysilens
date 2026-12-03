# 签名 APK 与 GitHub Releases

2026-12-03 调研既有离线刷题项目的 CI、签名验收、发布与恢复，以及 Hysilens 的 GitHub 兼容性。

## 既有流程及证据

| 环节 | 观察 |
| --- | --- |
| 合入检查 | `.github/workflows/ci.yml:1–79` 在 push、PR 和可复用调用时检查版本、内容源、练习逻辑、浏览器和 APK 构建。签名候选另由明确限定的事件触发（第 82–174 行），产物与正式发布分开。 |
| 版本与签名 | `tools/version.py:19–76` 以 `version.json` 为版本源，并检查 Manifest 和已打标签的版本。 `tools/build_apk.py:52–73` 从外部材料签名，检查证书、包名、版本和包内资源。 |
| 发布 | `.github/workflows/release.yml:1–41` 从指定 main 提交手动启动并先执行检查；第 43–123 行构建签名包并运行模拟器验收；第 125–172 行创建标签和草稿，回下载所有附件验证字节，再公开。 |
| 交付与恢复 | 正式验收记录显示，既有项目另外从已公开 Release 下载成品审计（`docs/acceptance/v2.0.0/README.md:5–14`）。发布中断时保留原标签和工作流产物，核对原提交及已有附件后补齐缺项（`docs/release-recovery.md:3–11`）。 |

## Hysilens 首发

1. 以 `version.json` 驱动 APK 版本和应用内显示。首版为 `0.1.0` 候选、Android `versionCode=1`，后续发布 APK 的 `versionCode` 递增。签名前固定本应用包名，创建本应用专用发布密钥并留有可恢复的离线备份。受信任的签名 job 从 Actions Secrets 读取密钥和口令，在临时位置构建并清理。用 `apksigner verify --print-certs` 核验证书 SHA-256 指纹，记录应用 ID、版本和 APK 摘要。 [Android 应用版本](https://developer.android.com/studio/publish/versioning) · [Android 应用签名](https://developer.android.com/studio/publish/app-signing)
2. 普通 PR CI 使用只读权限，验证内容、练习行为、页面和 APK 编译。受信任的发布工作流锁定获准的版本与完整 main 对象 ID，先跑检查，再用同一签名 APK 做首次安装、断网练习和重启后数据复查。第二次发版开始加入实际上一版 APK 保留数据的覆盖安装验收。 [GitHub Actions 手动触发](https://docs.github.com/en/actions/reference/workflows-and-actions/events-that-trigger-workflows#workflow_dispatch)
3. 发布 job 单独使用 `contents: write`。再次核对提交、版本、签名、校验和与标签/草稿的存在性。创建新标签后，以草稿上传 `hysilens-v0.1.0.apk`、`SHA256SUMS` 和记录提交、工作流、版本、签名的 `provenance.json`。从草稿回下载比较实际附件和签名后公开。随后用无需登录的路径再下载 APK，核对标签、摘要和证书并记录正式 URL。 [GitHub Release 管理](https://docs.github.com/en/repositories/releasing-projects-on-github/managing-releases-in-a-repository) · [GitHub CLI 草稿与标签检查](https://cli.github.com/manual/gh_release_create)
4. 中断恢复从原工作流的通过验收的同一份字节开始。标签、草稿和已上传附件一致时补齐缺项并重跑验证。附件内容冲突、签名不符或 Release 已公开时停在调查，版本修正使用后续版本。

## SHA-256 适配

- 本仓库公开。实际 GitHub REST 只读查询返回 `hash_algorithm=sha256`，main ref 的提交 ID 为 64 个小写十六进制字符，本地 Git SHA-256 推送已核对。既有项目的 `tools/release_guard.py:49–75` 需要调整两项约束，采用 64 字符的完整对象 ID，并核对仓库为 `NightingaleWK/hysilens`。 [目标仓库对象格式](https://api.github.com/repos/NightingaleWK/hysilens/hash-algorithm) · [目标仓库 main 引用](https://api.github.com/repos/NightingaleWK/hysilens/git/ref/heads/main)
- 上游 `actions/checkout` v6.1.0 已支持 64 字符 ref 输入，并从指定的完整提交 ID 或仓库 hash-algorithm API 确定对象格式，再执行对应的 Git 初始化。用固定提交的 checkout action 在首次 CI 验证 Git 版本、SHA-256 对象格式、`GITHUB_SHA`、`git rev-parse HEAD` 和远端引用，并覆盖 push、PR、只读手动触发的实际事件上下文。若 checkout 路径出现兼容问题，用支持 SHA-256 的 Git 初始化后拉取精确对象并校验，保留相同的提交约束。 [checkout 输入解析](https://github.com/actions/checkout/blob/v6.1.0/src/input-helper.ts#L86-L99) · [对象格式识别](https://github.com/actions/checkout/blob/v6.1.0/src/github-api-helper.ts#L130-L175) · [Git 初始化](https://github.com/actions/checkout/blob/v6.1.0/src/git-command-manager.ts#L367-L374)
- 正式发布再次比较获准对象 ID、Actions 事件对象 ID、实际 checkout 与工作流产物。若创建 ref 的 API 对 SHA-256 返回兼容性错误，核对远端标签仍为空后，用普通 Git 推送一个新标签，并回读完整对象 ID。若存在标签或草稿，走同一成品恢复流程。首次只读验证可验证读取、权限边界和 checkout，标签及 Release 写入在正式授权后验收。 [GitHub Git 引用接口](https://docs.github.com/en/rest/git/refs#create-a-reference)
