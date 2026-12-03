# 实施与验收计划

## 0. Git 基线与评审

- [x] 初始化 `main` 并绑定 `git@github.com:NightingaleWK/hysilens.git`。
- [x] 用 `version.json` 登记首版候选 `0.1.0`、`versionCode=1`。以 GitHub 目标的 SHA-256 对象格式推送初始提交，核对远端 `main`。
- [x] 建立 Trellis 规划任务，保存需求、设计、实施顺序和出处。
- [x] 用户确认开始实施。执行 `task.py start`，使用 `codex/android-safety-signs-app` 分支。
- [x] 安装候选通过后以 [PR #1](https://github.com/NightingaleWK/hysilens/pull/1) 合入 `main`。

## 1. 核对本地资料与公开版边界

- [x] 用共享会话的脚本和本机两份标准 PDF 重建离线 HTML，核对 226 项、228 张图和出处。
- [x] 保存用户对原试用功能的通过反馈和 [公开版改用本地导入的决定](public-import.md)。
- [x] 静态解析用户从系统选择的 HTML。验证 ID、编号、出处、关联、变更标记、大小和图像格式，单事务更换已验证的本机题库。
- [x] 用完整恢复版资料验证全部条目、双图、检修示意和变更筛选，达到 A1 的本机资料验收。

## 2. 验证 Android 壳与托管构建

- [x] 固定包名、`minSdk`、原生工具链与 WebView 内容源。构建只包含 Web 应用的调试包，实际选择测试 HTML 后进入图册。
- [x] 常规 Actions 在只读权限下检出源码，核对 `GITHUB_SHA`、检出的 HEAD 和远端引用。首发手动调度预检确认了准确的 64 位合入提交。
- [x] 在 Android 8.0 和 11 模拟器检查首次启动、飞行模式、文件导入和系统返回。留存 API 级别和 WebView 版本，小屏大字和无障碍树由 Chromium 复验。
- [x] 已安装的候选壳能离线看图，浏览器与 APK 使用同一套应用代码。

## 3. 完成学习闭环

- [x] 实现默认核心图册和组合筛选，补齐详情、原图放大、出处、新版专题及跨条目对照。
- [x] 实现看图背诵和最多五题的随机自评，固定题序、显示本轮结果，并加入错题回练。
- [x] 实现已掌握、错题和当前练习的落盘与恢复。落实返回位置、焦点、大字、题面替代文本及可理解的存储错误反馈。
- [x] 验收空范围、仅一项、重复点击、练习到最后一题、搜索或切换范围、追溯出处以及离线重启，达到 A2、A3、A5。

## 4. 候选包和覆盖升级

- [x] PR 在无正式签名凭据的常规 CI 中通过数据检查、练习引擎用例、浏览器回归、Android lint 与构建。
- [x] 用独立的测试包名和证书验证从 `versionCode=1` 到 `2` 的安装升级。覆盖安装后恢复已导入的题库、错题和未完成练习。后续版本可用上一正式 APK 验证升级。
- [x] 在模拟器复验公开版的全新安装、飞行模式导入和重启。记录系统及 WebView 版本，保留用户对原试用包的验收反馈。
- [x] 用户验收试用功能并选定首版公开交付范围。准备版本说明和签名发布，达到 A3–A5。

## 5. 正式发布与回下载

- [x] 确定首发为 `v0.1.0`，验证 `version.json` 与 APK 内版本一致。使用 hysilens 自己的长期发布证书，正式签名作业从 GitHub Actions Secrets 注入签名凭据。
- [x] 手动调度 `Release`，使用已核准的版本和完整提交 ID。验证目标仓库、`main`、标签和同名 Release 的状态。完成常规校验、正式签名、签名 APK 冒烟与产物来源校验。
- [x] 在有写权限的发布作业创建新标签及草稿，上传 APK、摘要及来源记录。回下载逐字节比对草稿附件，通过后转为正式版。
- [x] 从公开 Release 匿名下载，独立核对 APK 的摘要、包名、版本和证书指纹。下载文件与完成飞行模式学习测试的签名 APK 逐字节一致。安装说明已随 Release 公布。
- [x] 达到 A6，正式安装包可从 [GitHub Releases](https://github.com/NightingaleWK/hysilens/releases/tag/v0.1.0) 下载。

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
