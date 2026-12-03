# Android 本机预装题库

## 读取顺序

1. 应用启动时优先读取 IndexedDB 中有效的手动导入资料。
2. 成功读取本机资料且结果为空时，从现有 WebView 应用来源读取包内 `study-bank.txt`。该文件保存 UTF-8 学习 HTML 的原始字节。由 `HysilensCatalog.parseHTML` 读取静态 `DATA`，由已有的引擎校验目录，按现有方式转义与渲染文字和图片。
3. 包内资源缺失或读取失败时，进入现有的导入界面。若本机资料暂时读不到，保留原恢复入口与已保存的进度。采用现有 `activateBank` 路径恢复本机学习状态。IndexedDB 继续存放手动导入资料，包内默认资料随自用 APK 读取。原有进度继续使用 `hysilens.study.v1`。

## 本机构建

扩展 `android/app/build.gradle` 的 `PrepareWebAssets`，读取明确传入的 `-PstudyHtml=<本机文件>`。配置了输入时，将单个文件作为 Gradle 可追踪的输入，同步为包内 `assets/study-bank.txt`。配置了路径但文件无法读取时，构建失败。利用现有资产同步清理输出目录，从自用构建切换到普通构建时重新生成普通 APK 的固定资产清单。

真实输入取本机已校验的学习 HTML。构建完成后，把本机自用 APK 和摘要保存到 Git 忽略的 `dist/`，文件名标明自用。调试验证可以使用同一入口和自制 HTML。继续使用 Android 8.0 最低版本、当前的应用内版本来源和现有的 WebView 来源。 [素材与版本基线](research/bundled-study-bank.md)

## 签名与覆盖安装

本机签名材料的证书指纹与公开正式版 `v0.1.0` 一致。用该签名身份构建正式包名的自用 APK，并核对 APK 证书、包名和版本。先在模拟器从 v0.1.0 覆盖安装，验证原来的资料与练习状态可以继续使用。优先以当前 `version.json` 的版本验证同版覆盖。如需更高版本代码，在隔离的本机构建目录准备，并复核它与后续正常升级路径的关系。早期调试试用包使用独立包名，数据保存在自己的应用目录。 [旧包核对](research/bundled-study-bank.md)

## 公开产物校验

现在的 GitHub Actions 普通构建调用沿用默认 Gradle 输入。网络回下载、签名和固定文件清单继续走原流程。现有 `tools/release_manifest.py` 对额外的包内资料会报错，因此也可用于复查本机从自用构建切回普通构建时的输出。普通 CI 使用自制资料。
