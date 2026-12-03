# 0.1.0 首轮实现与验证

2026 年 12 月 3 日收到开始实施确认，Trellis 任务进入实施，工作分支为 `codex/android-safety-signs-app`。

## 试用资料

从本机找到与共享会话上传记录相符的两份标准文件，文件名和大小分别为 `GB+2894-2025.pdf`（48,295,473 字节）与 `29481-2013-gbt-cd-300.pdf`（5,518,388 字节）。本次读取的 SHA-256 分别为 `d6050c6c0c142653f5d89caa8b54c98ddd2ba617b921e7de8a7675c65a7746b9` 与 `322fa69655b9d1e7726cb63d6503e11860ea066d783f5b2866a5107a734e9590`。

按共享会话的生成脚本在本机重建条目、图片和离线网页。恢复 139 项通用标志、80 项电气标志和 7 项检修标示牌示意，共 226 项、228 张图。四个复习分层为 60／66／57／43。静态 HTML 导入与重建 JSON 导入的条目逐一相同，试用 APK 的图片与本次重建来源逐字节一致。重建结果的验证依据是共享会话生成脚本和本机找到的标准文件。原交付 HTML 和图册 PDF 未取得，公开版由使用者选择本机资料。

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

## 用户试用和交付决定

2026 年 12 月 3 日，用户回复「测试没问题」。这是试用功能通过的用户反馈，机型、Android 版本和安装包摘要未随反馈提供。用户随后选定公开 APK 与本地导入 HTML 的交付方式，公开版开展新增入口与本机保存复验。 [公开版交付方案](public-import.md)

## 公开导入版本机验证

在独立的 Chromium 配置中，通过「导入 HTML」选中恢复版文件。核心范围显示 60 项，切换全部后逐项打开 226 个详情，对照出处、228 张图与关联链接，确认三个来源和四个复习分层的总数。7 个检修图样均带「学习示意」标识，`G1-07` 显示标准来源，`G4-01` 显示两张图。答完第一题后彻底关闭并重开浏览器，恢复到第二题，最终完成 4／5 并进入单题错题复习。期间页面没有向应用来源之外发送请求。输入文件大小 8,662,484 字节，SHA-256 为 `6153b35942a6187c641ed64d4cc9ca03f57be2952990deff27bccdb99b0e8ae2`。

包含本机 HTML 的 Playwright 验证确认 226 个标志、228 张可解码图样。合成资料覆盖取消选择、错误格式、读取失败、写入事务失败、导入替换和本地存储不可用。Python 内容检查 3 项及发布检查 9 项通过。

本地使用正式签名身份通过 Gradle lint 和发布构建。签名证书 SHA-256 为 `d2c02630d53743b742d2cc5eb752598e3767f59d7b20074a7523dab17aa977ba`。检查确认 APK 包名及版本、Android 最低版本、Web 资产与版本文件，包内不含学习题库，清单不请求联网或广泛存储权限。

使用 320 px 宽和 150% 字号复验实际题库的练习。页面没有横向溢出。Chromium 无障碍树在揭晓前提供题面图样说明，揭晓后提供放大操作、口述答案及出处。

## 公开导入版 Android 验证

Android 8.0 的 Chrome WebView 69.0.3497.100 和 Android 11 的系统 WebView 83.0.4103.120 均在飞行模式下完成首次安装、取消文件选择、实际导入、抽考、系统返回、停止进程后恢复、覆盖升级及错题复习。两个调试包在 `versionCode=1` 到 `2` 的升级后都从第二题继续。受检源码通过 PR #1 合入 `main`，合入提交的文件树与通过验收的提交一致。 [Android 8.0 和 11 验收](https://github.com/NightingaleWK/hysilens/actions/runs/47108266071) · [合入记录](https://github.com/NightingaleWK/hysilens/pull/1)

最初 Android 11 冒烟测试用 shell 注入的点击在系统选取器没有打开文件。Android 11 文件列表按触摸工具类型处理点击，shell 输入不带手指标记。测试改用系统选取器的键盘焦点和回车激活，复跑通过。 [初次运行](https://github.com/NightingaleWK/hysilens/actions/runs/47106479256) · [Android shell 输入](https://android.googlesource.com/platform/frameworks/base/+/android-11.0.0_r1/cmds/input/src/com/android/commands/input/Input.java#382) · [系统选取器键盘处理](https://android.googlesource.com/platform/packages/apps/DocumentsUI/+/android-11.0.0_r1/src/com/android/documentsui/dirlist/InputHandlers.java#83)

## v0.1.0 正式发布

GitHub Actions 的首轮 Android 11 作业下载 Gradle 依赖时收到 Maven Central 429。同一发布运行重试失败作业，Android 8.0 和 11 检查、正式签名、签名 APK 导入及离线练习、发布流程全部成功。APK 通过 Android 11 模拟器飞行模式安装、导入、练习、重启和错题复习。草稿附件与公开附件都通过逐字节核对。 [发布工作流](https://github.com/NightingaleWK/hysilens/actions/runs/47109317562)

独立匿名下载 APK、`SHA256SUMS` 和 `provenance.json`，与签名作业保存的三份文件逐字节相同。远端 `v0.1.0` 标签指向 `9d531117a46c6fd83a51f8e7716485837d6ad961fb2a50cba1918d9b92974637`。正式 APK 版本为 `0.1.0`，`versionCode=1`，包名为 `io.github.nightingalewk.hysilens`，最小 API 26。权限清单、五个 Web 资源、版本 JSON 和两份 Android Baseline Profile 通过核对。 [公开 Release](https://github.com/NightingaleWK/hysilens/releases/tag/v0.1.0)

| 验证项 | 结果 |
| --- | --- |
| Release APK 字节数 | 1,759,499 |
| APK SHA-256 | `647098c613299eb89137d887002d1977c4cd47f5546978059a3c467fab226abe` |
| 证书 SHA-256 | `d2c02630d53743b742d2cc5eb752598e3767f59d7b20074a7523dab17aa977ba` |
| Web 资产 SHA-256 | `b0ac5534649ecfb05cd179d43892b84fd6f48ecee20fd69a2e780d3925c76f10` |
