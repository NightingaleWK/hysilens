# 0.1.0 首轮实现与验证

2026 年 12 月 3 日收到开始实施确认，Trellis 任务进入实施，工作分支为 `codex/android-safety-signs-app`。

## 试用资料

从本机找到与共享会话上传记录相符的两份标准文件，文件名和大小分别为 `GB+2894-2025.pdf`（48,295,473 字节）与 `29481-2013-gbt-cd-300.pdf`（5,518,388 字节）。本次读取的 SHA-256 分别为 `d6050c6c0c142653f5d89caa8b54c98ddd2ba617b921e7de8a7675c65a7746b9` 与 `322fa69655b9d1e7726cb63d6503e11860ea066d783f5b2866a5107a734e9590`。

按共享会话的生成脚本在本机重建条目、图片和离线网页。恢复 139 项通用标志、80 项电气标志和 7 项检修标示牌示意，共 226 项、228 张图。四个复习分层为 60／66／57／43。静态 HTML 导入与重建 JSON 导入的条目逐一相同，APK 的图片与本次重建来源逐字节一致。原交付 HTML、图册 PDF 的字节与逐项交叉校对仍待取得，公开版本还需记录图样的分发依据。

## 本机验证

| 测试 | 结果 |
| --- | --- |
| 资料导入和检查 | 226 条全部通过编号、目录计数、出处、图样格式和关联 ID 检查。228 张图可由浏览器解码。三个内容回归通过。 |
| 学习交互 | 7 个引擎回归和 3 个浏览器回归通过。完整资料中测试了核心 60 项、全部 226 项、`G1-07`、双图、5 题自测 4／5、关闭重开后续练和错题复习。320 px 窄屏以及 150% 字号验收通过。 |
| Android 构建 | Gradle lint、常规调试构建及调试高版本号构建通过，临时测试证书签名的发布构建通过校验。 |
| 完整试用 APK | 包名 `io.github.nightingalewk.hysilens.debug`，版本 `0.1.0`，`versionCode=1`，minSdk 26，targetSdk 36。签名校验通过。包内 226 项、228 张图、233 个网页资源和生成的版本文件均通过核对。Manifest 无联网权限。 |
| 发布工具 | 8 个发布回归、版本检查、actionlint 和 SHA-256 Git 引用检查通过。 |

试用包为 `dist/hysilens-v0.1.0-trial.apk`，大小 8,784,682 字节，SHA-256 为 `d7e2baaf0fcceeb25ba913efd3df7351c5e2e3205709fb69d969f54c69b832ec`。使用调试签名与试用包名，学习记录保存在该应用内。试用 APK 和标准文件存放本机。

## 托管 Android 检查

首轮 Android 11（API 30）通过飞行模式安装、系统返回、进程重启、覆盖升级和错题复习。Android 8.0（API 26）的默认镜像报告 `Current WebView package is null`，启动后显示页面加载失败。根因是最低版本测试镜像缺少可用的 WebView provider。

换用 Google APIs 系统镜像后，Android 8.0 使用 Chrome WebView 69.0.3497.100，Android 11 使用系统 WebView 83.0.4103.120，两者均通过相同流程。测试包从 `versionCode=1` 覆盖升级到 `2`，可恢复未完成的第二题。冒烟脚本现在记录启动 provider 和失败日志，试用包提供系统 WebView 无法使用时的恢复提示。

[首轮 Actions 记录](https://github.com/NightingaleWK/hysilens/actions/runs/47094468694) · [Android 8.0 和 11 复核](https://github.com/NightingaleWK/hysilens/actions/runs/47095485526)

包含新恢复提示的源码在草稿 PR 的 Android 8.0 和 Android 11 检查再次通过。同期 push 作业有一次 Maven Central 429，PR 上的同版本编译完成。 [恢复提示的 PR 检查](https://github.com/NightingaleWK/hysilens/actions/runs/47096446356)

## 本机发版演练

使用独立的临时测试证书，对 226 项资料的正式包名 APK 执行完整签名、版本和资源核对，并生成 APK、`SHA256SUMS` 和 `provenance.json` 三件套。演练发现 Android 构建会附加两份已知的 Baseline Profile。校验接受这两条固定路径，对其他附加资源继续拒绝。用修正后的校验器核对原签名产物及独立目录的副本，全部通过。演练使用本机目录和临时测试证书，正式签名和 GitHub 草稿附件核验会在首发时执行。

## 待验收

至少一台目标真机仍需确认飞行模式、系统大字、读屏与覆盖安装，随后确认正式发布素材和签名版本。A6 以正式 Release 下载包的实测记录为准。
