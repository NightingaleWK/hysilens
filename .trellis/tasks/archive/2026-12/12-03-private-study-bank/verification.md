# 本机自用 APK 验证

## 产物

2026 年 12 月 3 日，在本机用 JDK 17、Android SDK Platform 36 和 Build Tools 36.0.0 构建 `dist/hysilens-v0.1.0-personal.apk`。包大小为 7,753,754 字节，SHA-256 为 `c4cbbe3e0c03b75abe7c91b3d76ab0442154c6efbe51e157c4534c9bb25f113f`，校验文件是 `dist/hysilens-v0.1.0-personal.apk.sha256`。

使用与公开 v0.1.0 相同的 `io.github.nightingalewk.hysilens` 包名、`versionCode=1` 和签名证书。`apksigner` 复核证书 SHA-256 为 `d2c02630d53743b742d2cc5eb752598e3767f59d7b20074a7523dab17aa977ba`。APK 内只有一份 `assets/study-bank.txt`，与本机恢复版 HTML 逐字节一致。直接对 APK 内的内容运行应用解析器得到 226 项、228 张图，资料出处来自同一份校验过的输入。 [本机输入基线](research/bundled-study-bank.md)

## Android 模拟器

环境为本机隔离的 Android 11 模拟器、API 30、WebView `83.0.4103.120`。

- 飞行模式全新安装上述签名 APK 后，直接打开内置图册，默认核心范围 60 项。随机抽考、系统返回、答错、停止进程后续练和错题复习通过。
- 从已发布的签名 v0.1.0 开始，经系统选择器导入独立的六项自制资料，答错第一题并停在第二题。覆盖安装自用 APK 后，核对 `versionCode` 从 1 到 1，原练习继续显示第二题，错题可复习，图册仍使用原来导入的六项资料。 [v0.1.0 基线](https://github.com/NightingaleWK/hysilens/releases/tag/v0.1.0)

## 普通构建与回归

- 同一工作区从自用构建切回默认的签名 Release 构建。现有公开校验接受普通 APK，确认没有包内题库；同一校验会拒绝包含该资源的自用 APK。
- 显式传入不存在的题库时，Gradle 在生成资产之前报告输入错误。Android `lintRelease` 通过。
- JavaScript 语法检查、10 项 Web 单测、10 项 Chromium 用例、3 项内容单测和 9 项发布单测通过。浏览器覆盖真实资料导入、内置题库首次打开、已有导入资料优先及临时读取失败时的进度保留。
- 原题库和 APK 位于 Git 忽略的 `.reference/` 和 `dist/` 路径。公开 Release 工作流、包清单校验逻辑和版本文件沿用仓库基线。
