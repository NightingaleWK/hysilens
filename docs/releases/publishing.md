# Android 正式发布

任务完成时交付内置完整题库的本地体验包供用户验收。用户明确安排正式发布后，在通过验收的发布提交中准备 `version.json` 和版本说明。从上一正式版递增正式 `versionCode`，正式 APK 统一命名为 `hysilens-v<正式版本>.apk`，标签为 `v<正式版本>`。公开 APK 打包界面、应用逻辑和版本信息，学习资料由使用者从手机上导入。CI 检查 `web/data/` 的 Git 跟踪状态，在运行器临时目录生成自制测试 HTML，通过 Android 系统文件选择器导入并验证离线练习。

公开安装包的验收条款和本地体验步骤分别见[正式发布规范](../../openspec/specs/android-release/spec.md)和[Android 构建与体验交付](../workflow/engineering/android-build.md)。

## 签名准备

为应用保留一份可恢复的长期发布密钥。将密钥文件的 Base64 内容、密钥库口令和私钥口令分别配置为 GitHub Actions 密钥 HYSILENS_KEYSTORE_B64、HYSILENS_STORE_PASSWORD、HYSILENS_KEY_PASSWORD。将别名和证书 SHA-256 指纹配置为仓库变量 HYSILENS_KEY_ALIAS、HYSILENS_SIGNER_SHA256。签名步骤从临时文件读取密钥，完成后删除文件。覆盖升级继续使用相同包名和证书。

## 正式发布

1. 在 GitHub Actions 中手动运行 Release，选择 main，输入 version.json 中的正式版本和已验收提交的完整 64 位十六进制 SHA。
2. 工作流核对版本与提交，执行 CI，并签名和测试实际 APK。APK 中的 Web 文件逐一与已核准源码对照，`provenance.json` 记录 Web 资产、签名证书和 APK 的 SHA-256 摘要。发布作业用新标签创建草稿，上传 APK、`SHA256SUMS` 和 `provenance.json`，从草稿下载并校验文件后公开。
3. 查阅运行结果中的公开下载验证。从 Release 下载实际 APK，在目标真机上确认安装和飞行模式学习。后续版本使用递增的 Android versionCode。

## 中断恢复

在标签和草稿均未建立时，可针对同一经确认的源码和版本重跑。标签或草稿已存在时，先核对标签所指提交，再下载原工作流保存的 hysilens-release-assets。核对 APK、SHA256SUMS、provenance.json 和签名证书指纹，确认草稿现有附件与原成品一致后，补传缺少的附件并重新从草稿下载，逐字节核对后公开。

遇到标签或附件冲突时先调查来源；已公开版本的修复采用新版本。公开之后的回下载失败可仅重复公开下载和校验，错误成品的修正仍走新版本。
