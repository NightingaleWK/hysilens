# 首版技术设计

## 技术路线

沿用 himeko 的离线网页交互加小型 Android 外壳。首版拟采用 HTML、CSS 和 JavaScript 编写学习界面，采用 Java Activity、Gradle Wrapper 和 AndroidX WebKit 构建 APK。将确认过的 HTML 视为内容和行为样本，移动端根据屏幕和返回操作做适配。普通浏览器运行同一份页面用于开发和验收，Android 验证覆盖系统栏、WebView 版本与本机存储。Gradle Wrapper 固定构建工具版本，AndroidX 提供应用内静态资源加载。

## 目录和运行边界

| 位置 | 职责 |
| --- | --- |
| `web/` | 图册、看图背诵、随机抽考、错题和本机学习状态 |
| `web/data/` | 结构化条目、内容来源及 `images/` 下按编号索引的图样，生成后成组替换 |
| `android/` | Android 壳、Gradle Wrapper、应用标识、包内资源和系统交互 |
| `tools/`、`tests/` | 原件提取、数据核对、版本检查和验收 |
| `.github/workflows/`、`docs/releases/` | CI、签名发版和用户安装说明 |

```mermaid
flowchart LR
    A["已确认的 HTML 和 PDF"] --> B["条目、图样、来源校对"]
    B --> C["网页练习界面"]
    C --> D["Android WebView 本地资源"]
    C --> E["本机学习状态"]
    D --> F["签名 APK"]
    F --> G["GitHub Releases"]
```

Android 把静态资源打包到 APK，使用 `WebViewAssetLoader` 从固定的应用内 HTTPS 源提供页面、脚本、图片及数据。Activity 处理系统返回、系统栏和 WebView 生命周期。应用采用包内资源和本机存储，Manifest 无联网权限；WebView 只打开应用内资源，关闭文件 URL 访问和未经授权的跳转。 [Android 应用内 WebView 内容](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content)

包名拟定为 `io.github.nightingalewk.hysilens`。最低版本拟定为 Android 8.0（API 26），沿用 himeko 的设备覆盖目标。实施时锁定相互兼容的 JDK、Gradle、AGP、SDK 和 AndroidX 版本，并覆盖最低设备、Android 11 WebView 和当前 API 的边缘到边缘布局。Android 版本与 WebView 能力分别查验。当前 WSL 的 PATH 中未发现 JDK 或 Android SDK 工具，首个托管构建和模拟器验证安排在 GitHub Actions。

## 内容导入契约

从用户确认的 HTML 静态解析 `DATA` JSON。保留原件摘要和导入版本，将其中的内嵌图片无损解码为本地资源。PDF 用来核对页码、图样和学习分层。原件存放在本机输入目录，公用仓库的内容和发版资源以已核实的分发依据为准。

| 字段 | 约定 |
| --- | --- |
| `id` | 沿用 `G…`、`E…`、`F-…`，用作图样、关联和学习进度的稳定键 |
| `source`、`code`、`printed`、`page` | 记录标准版本、条款或编号、正文页和 PDF 页 |
| `name`、`category`、`purpose`、`place`、`oral` | 保留现有名称、类别、作用、位置和四段式口述 |
| `priority`、`flags`、`basis`、`note` | 保存自编优先级、可叠加变更标记、原文依据和备考释义 |
| `images`、`links` | 保留一个或多个图样及显示顺序，关联指向真实存在的其他条目 |

原 HTML 的「2013 版及对应图样」筛选覆盖 80 条 E 系条目，复习优先级中的「对照」为 43 项。手机版保留 E 系搜索范围与具体对照关系，并在对照图片旁标注标准号。37 项新增、34 项修改图样、9 项变更名称分别按标记验收，一条可同时具有多个标记。图样使用核准资料中的裁切内容，保持原有比例和色彩。

## 手机上怎么用

- **图册。** 默认核心条目，顶部提供搜索和筛选。列表按需加载图样，详情可查看和放大原图，并查看出处、作用、位置、口述模板和相关图样。返回时恢复原筛选、搜索词与浏览位置。
- **练习。** 从选定范围启动看图背诵或五题抽考。题面先呈现原图和口述要求，揭晓后才显示答案及自评按钮。抽考锁定本轮队列，给出实际分数并可进入错题。底部主要操作适应单手使用与系统手势区。
- **错题。** 从结果页和学习入口均可进入本机错题，逐张复习。通过文本与图标表示状态，让读屏、放大字体和浅色界面下的反馈保持清晰。

## 本机状态与兼容性

使用固定 WebView 源下的应用私有 Web Storage，保存带 `schemaVersion` 的状态。每个已掌握、待复习条目以原编号索引。练习状态保存范围、队列、当前索引、揭晓状态和已自评结果。一次操作在同一份快照中落盘，避免重复计分和进度错位。存储不可用时显示本轮保存状态和恢复入口，保留可读数据。更新内容时保留现有编号并开展升级回归。

应用版本来自根目录 `version.json`，构建读取 `version`、`versionCode`。包名、签名证书和本地内容源固定。调试构建使用独立包名和测试签名，正式升级使用同一包名与证书、递增的 `versionCode`。 [Android 应用版本](https://developer.android.com/studio/publish/versioning) · [Android 应用签名](https://developer.android.com/studio/publish/app-signing)

## 构建和发布

常规 CI 检查内容、网页流程、版本和 APK 编译。GitHub Actions 手动发版指定版本及完整的获准 `main` 提交，完成签名构建和 Android 验收后，再让有写权限的发布作业创建新标签及草稿。回下载验证成功后发布 Release。交付件为 `hysilens-v0.1.0.apk`、`SHA256SUMS` 和构建来源记录。版本说明标注支持的 Android 版本、安装方法和专项备考范围。发布时依据目标设备的实际侧载体验和当期开发者验证要求确认安装说明。 [Android 开发者验证](https://developer.android.com/developer-verification)

hysilens 的 Git 对象格式为 SHA-256，需在 GitHub 托管 runner 上实测校验事件 SHA、检出的 HEAD 和远端提交一致。himeko 使用的 40 位提交校验、私有仓库断言和历史 APK 基线按本仓库条件调整。首版使用全新安装及隔离的同签名升级样本，后续继承真实已发布 APK 回归。 [发版调研](research/release.md)

遇到构建或安装失败时修复后重跑受检版本。发布在草稿途中中断时检查现有标签、提交及附件再恢复。已发布版本的问题由带新版本号的修复包交付，滚动升级时验证原学习记录。 [GitHub Releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)
