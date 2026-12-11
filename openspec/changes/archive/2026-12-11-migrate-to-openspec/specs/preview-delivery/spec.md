# preview-delivery Specification

## Purpose

规定本机完整题库体验版的编号、覆盖升级、验包及交付边界，确保验收者每次可辨识最终改动对应的本机包，并能保留手机上已有的导入资料和练习进度。

## ADDED Requirements

### Requirement: 从最终改动交付本地体验包

每次完成实施或修改任务 MUST 从最终改动构建内置完整题库的体验 APK，验证成品，保存在本机忽略的 dist/，向验收者提供可打开的 APK 链接和体验构建号。原件、体验包和构建记录仅用于个人设备及任务验收。

#### Scenario: 连续交付及覆盖升级

- **WHEN** 准备下一份体验包
- **THEN** 沿用 version.json 的基准版本、本机既有调试证书及 io.github.nightingalewk.hysilens.debug 包名。从 1000 起跨基准版本递增，取高于现存记录及已交付最高号的下一可用号。APK manifest 与版本资产都使用该体验构建号。锁定共享的编号和构建输出，每个 `dist/hysilens-v<version>-preview.<code>.apk` 对应唯一的一份字节。

#### Scenario: 体验包验收与记录

- **WHEN** 实际 APK 将交给用户
- **THEN** 核对包名、签名、版本、五个运行时 Web 资产、根 LICENSE，以及与完整 HTML 字节一致的唯一 assets/study-bank.txt。从干净的资料存储启动可打开预期题量的图册，已有有效手工导入的设备继续使用保存的资料。将 version、versionCode、file、commit、runtimeDirty、builtAt、apkSha256、signerSha256、webAssetsSha256、studySha256 追加写入 dist/preview-builds.jsonl。清理旧 APK 时仍保留编号记录。

### Requirement: 按显式输入打包本机资料

构建 MUST 仅在显式传入 studyHtml 属性时打包相应本地 HTML，按原字节保存为 assets/study-bank.txt，交由应用的静态数据解析器读取。

#### Scenario: 有效或缺失的构建输入

- **WHEN** 本机显式指定完整 UTF-8 HTML
- **THEN** 文件成为 Gradle 的受跟踪构建输入，变更会体现在包内；路径缺失时构建失败。

#### Scenario: 切回默认构建

- **WHEN** 同一工作区构建了内置题库，随后省略 studyHtml 重建
- **THEN** 本次生成的资产和 APK 去除上次内置的资料，首次启动提供导入入口。仅含默认资产的成品才能通过公开发布验包。
