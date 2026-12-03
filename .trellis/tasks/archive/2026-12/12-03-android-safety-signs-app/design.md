# 首版技术设计

## 技术路线

沿用 himeko 的离线网页交互加小型 Android 外壳。首版拟采用 HTML、CSS 和 JavaScript 编写学习界面，采用 Java Activity、Gradle Wrapper 和 AndroidX WebKit 构建 APK。将确认过的 HTML 视为内容和行为样本，移动端根据屏幕和返回操作做适配。普通浏览器运行同一份页面用于开发和验收，Android 验证覆盖系统栏、WebView 版本与本机存储。Gradle Wrapper 固定构建工具版本，AndroidX 提供应用内静态资源加载。

## 目录和运行边界

| 位置 | 职责 |
| --- | --- |
| `web/` | 图册、看图背诵、随机抽考、错题和本机学习状态 |
| `web/data/` | 本地教材审查的生成目录，整个目录独立于 Android 打包输入 |
| `android/` | Android 壳、Gradle Wrapper、应用标识、包内资源和系统交互 |
| `tools/`、`tests/` | 原件提取、数据核对、版本检查和验收 |
| `.github/workflows/`、`docs/releases/` | CI、签名发版和用户安装说明 |

```mermaid
flowchart LR
    A["持有的离线 HTML"] --> B["选取文件并校验"]
    B --> C["本机题库"]
    C --> D["离线练习"]
    D --> E["本机学习状态"]
    F["Web 应用与 Android 外壳"] --> G["签名 APK"]
    G --> H["GitHub Releases"]
```

Android 把界面和逻辑打包到 APK，使用 `WebViewAssetLoader` 从固定的应用内 HTTPS 源提供页面和脚本。Activity 处理系统返回、系统栏、系统文档选择器及 WebView 生命周期。Manifest 无联网权限，WebView 的主页面使用包内资源。本机选择的资料由文件导入流程读取。 [Android 应用内 WebView 内容](https://developer.android.com/develop/ui/views/layout/webapps/load-local-content) · [公开版交付方案](public-import.md)

包名拟定为 `io.github.nightingalewk.hysilens`。最低版本拟定为 Android 8.0（API 26），沿用 himeko 的设备覆盖目标。实施时锁定相互兼容的 JDK、Gradle、AGP、SDK 和 AndroidX 版本，并覆盖最低设备、Android 11 WebView 和当前 API 的边缘到边缘布局。Android 版本与 WebView 能力分别查验。当前 WSL 的 PATH 中未发现 JDK 或 Android SDK 工具，首个托管构建和模拟器验证安排在 GitHub Actions。

## 内容导入契约

从用户选择的离线 HTML 静态解析 `DATA` JSON，逐项校验字段、关联与 JPEG 或 PNG。有效题库以单个快照保存在手机本机的 IndexedDB。PDF 用于人工核对页码、图样和学习分层。应用读取题库与图样时始终可离线使用。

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

常规 CI 从系统文件选择器导入自制测试 HTML，检查网页流程、版本和 APK 编译。GitHub Actions 手动发版指定版本及完整的获准 `main` 提交，完成签名构建、资产清单核对和 Android 验收后，再让有写权限的发布作业创建新标签及草稿。回下载验证成功后发布 Release。交付件为 `hysilens-v0.1.0.apk`、`SHA256SUMS` 和构建来源记录。版本说明包含 Android 支持版本、安装方法和离线导入步骤。 [Android 开发者验证](https://developer.android.com/developer-verification)

hysilens 的 Git 对象格式为 SHA-256，需在 GitHub 托管 runner 上实测校验事件 SHA、检出的 HEAD 和远端提交一致。himeko 使用的 40 位提交校验、私有仓库断言和历史 APK 基线按本仓库条件调整。首版使用全新安装及隔离的同签名升级样本，后续继承真实已发布 APK 回归。 [发版调研](research/release.md)

遇到构建或安装失败时修复后重跑受检版本。发布在草稿途中中断时检查现有标签、提交及附件再恢复。已发布版本的问题由带新版本号的修复包交付，滚动升级时验证原学习记录。 [GitHub Releases](https://docs.github.com/en/repositories/releasing-projects-on-github/about-releases)
