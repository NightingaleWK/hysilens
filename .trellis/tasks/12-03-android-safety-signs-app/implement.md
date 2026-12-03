# 实施与验收计划

## 0. Git 基线与评审

- [x] 初始化 `main` 并绑定 `git@github.com:NightingaleWK/hysilens.git`。
- [x] 用 `version.json` 登记首版候选 `0.1.0`、`versionCode=1`。以 GitHub 目标的 SHA-256 对象格式推送初始提交，核对远端 `main`。
- [x] 建立 Trellis 规划任务，保存需求、设计、实施顺序和出处。
- [x] 用户确认开始实施。执行 `task.py start`，使用 `codex/android-safety-signs-app` 分支。
- [ ] 安装候选通过后以 PR 合入 `main`。

## 1. 冻结图样和数据基线

- [ ] 收到确认版离线 HTML 与 PDF 后计算摘要，记录原件来源、版本和收录边界。
- [ ] 静态解析 HTML 中的条目 JSON。验证所有 ID、编号、出处、关联、变更标记和图片格式。按条目比较迁移结果，兼顾同名标志、双图条目、检修示意和新旧图样。
- [ ] 对照 PDF 和现行标准，分别确认标准原图、备考释义和检修示意的表示方式，记录实际发布资源的分发依据。发现不一致时登记到具体 ID，核对后才形成内容基线。
- [ ] 退出条件为 A1。保留数据清点和原 PDF 页码核对结果。

## 2. 验证 Android 壳与托管构建

- [ ] 固定包名、`minSdk`、原生工具链与 WebView 内容源。构建首个调试包，将图样和核心浏览流程放入 APK。
- [ ] 常规 Actions 在只读权限下检出源码。记录 runner Git 版本、对象格式和本次提交 ID，比较 `GITHUB_SHA`、检出的 HEAD、受检远端引用。验证 64 位提交的手动调度仍使用精确源码。
- [ ] 在模拟器与可用真机检查首次启动、飞行模式、资源读取、系统返回和系统字体，确认最低 Android 版本与实际 WebView 能力。留存 API 级别和 WebView 版本。
- [ ] 退出条件为已安装的候选壳能离线看图，浏览器与 APK 使用同一批校验过的资源。

## 3. 完成学习闭环

- [ ] 实现默认核心图册和组合筛选，补齐详情、原图放大、出处、新版专题及跨条目对照。
- [ ] 实现看图背诵和最多五题的随机自评，固定题序、显示本轮结果，并加入错题回练。
- [ ] 实现已掌握、错题和当前练习的落盘与恢复。落实返回位置、焦点、大字、屏幕阅读器及可理解的存储错误反馈。
- [ ] 验收空范围、仅一项、重复点击、练习到最后一题、搜索或切换范围、追溯出处以及离线重启。退出条件为 A2、A3、A5。

## 4. 候选包和覆盖升级

- [ ] PR 在无正式签名凭据的常规 CI 中通过数据检查、练习引擎用例、浏览器回归、Android lint 与构建。
- [ ] 用独立的测试包名和证书验证从低 `versionCode` 到高 `versionCode` 的安装升级。写入真实的错题、掌握和未完成练习，再执行覆盖安装并验证。后续版本加验上一正式 APK。
- [ ] 在模拟器和至少一台目标真机验证候选包的净安装、飞行模式、重启和小屏流程。记录机型、Android 版本、WebView 版本、包摘要和结果；修复后从对应检验环节复验。
- [ ] 用户验收首版内容及交付范围，确认受检版本后准备版本说明和签名发布。退出条件为 A3–A5。

## 5. 正式发布与回下载

- [ ] 查看上一版记录、确定发布版本，验证 `version.json` 与 APK 内版本一致。首发创建 hysilens 自己的长期发布证书，保留受控备份。签名文件与口令在受控位置管理，正式签名作业按需注入。
- [ ] 手动调度 `Release`，使用已核准的版本和完整提交 ID。验证目标仓库、`main`、标签和同名 Release 的状态；运行常规校验、正式签名、签名 APK 冒烟与产物来源校验。
- [ ] 在有写权限的发布作业创建新标签及草稿，上传 APK、摘要及来源记录。回下载逐字节比对草稿附件，通过后转为正式版。
- [ ] 从公开 Release 再次下载，独立核对实际 APK 的摘要、包名、版本和证书指纹。用下载包完成一次飞行模式学习流程，整理分享给同伴的 Release 链接和安装说明。
- [ ] 退出条件为 A6，用户得到可直接从 Releases 下载的正式安装包。

## 预定验证命令

以下命令对应计划新增的检查入口，由实施分支补齐。

```bash
python3 tools/check_content.py
python3 tools/version.py check --against-git-tags
npm ci
npm test
(cd android && ./gradlew :app:lintDebug :app:assembleDebug)
apksigner verify --verbose --print-certs dist/hysilens-v0.1.0.apk
apkanalyzer manifest application-id dist/hysilens-v0.1.0.apk
apkanalyzer manifest version-name dist/hysilens-v0.1.0.apk
apkanalyzer manifest version-code dist/hysilens-v0.1.0.apk
(cd dist && sha256sum -c SHA256SUMS)
```

## 检查与恢复重点

| 情形 | 处理 |
| --- | --- |
| 原件缺失或图样对不上 | 核对用户确认原件和原始标准，记录对应 ID，优先恢复可验证的内容来源，再冻结导入。 |
| Android 低版本 WebView 表现有差异 | 用最低目标版本验证 JS、CSS 和状态存储，收敛兼容实现并实测。 |
| GitHub 运行器或工具假定提交 ID 为 40 位 | 在接入发布凭据前完成 64 位提交校验，改用支持 SHA-256 的检出和新标签入口，再核对远端对象。 |
| 草稿发布中断 | 根据标签、提交和已上传附件逐项确认状态，复用同一轮的已验收产物完成草稿。已发布修复采用新版本。 |
| 正式 APK 升级测试失败 | 暂缓该候选交付，核对签名、包名、版本与学习状态，修复后重跑覆盖升级。 |

参考 [内容迁移调研](research/study-materials.md)、[考试与标准核对](research/exam-standards.md) 和 [发版调研](research/release.md)。
