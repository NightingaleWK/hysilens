# Hysilens · 电工安全标识练习

面向电工证备考的 Android 学习工具，帮助考生识读安全标识并进行专项练习。项目处于规划阶段。

## 版本管理

- `main` 记录项目基线和合入的改动，开发改动通过分支和 pull request 合入。
- `version.json` 是版本号的唯一来源。当前登记首版候选 `0.1.0`，Android `versionCode` 为 `1`。每个新发布的 APK 使用递增的 `versionCode`。
- 正式版本为通过验收的指定提交创建 `v<版本号>` 标签，在 [GitHub Releases](https://github.com/NightingaleWK/hysilens/releases) 提供签名 APK。已发布的标签和 APK 保持可追溯。
- 签名材料与本机输入文件保存在仓库之外，构建产物通过发布附件交付。

## 首版计划

[需求和验收](.trellis/tasks/12-03-android-safety-signs-app/prd.md) · [技术设计](.trellis/tasks/12-03-android-safety-signs-app/design.md) · [实施与发版](.trellis/tasks/12-03-android-safety-signs-app/implement.md)
