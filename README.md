# Hysilens · 电工安全标识练习

面向低压电工证备考的 Android 离线学习工具。图册默认显示核心标志，可查看两个标准的对应图样。练习可选题库、顺序或随机背诵、自定题量抽考，也能通过题本跳题，在本机续练。正式 APK 通过 [GitHub Releases](https://github.com/NightingaleWK/hysilens/releases) 交付。

## 手机上使用

在 Android 8.0 或更新的系统上安装 APK。首次打开后选择「导入 HTML」，从手机文件中选取已有的《低压电工安全标志_离线背诵与抽考.html》。打开图册详情后，可在底栏翻题、打开题表、收藏和标记掌握。「复习」汇集答错的题和已收藏的标志。底部「设置」可更换学习资料，右上角图标可快速切换外观。学习功能可离线使用。

## 本机构建自用 APK

配置下文的 Android 工具链和本机签名后，在构建时传入学习 HTML 的绝对路径。

```bash
./android/gradlew -p android -PstudyHtml="/absolute/path/to/学习页.html" :app:assembleRelease
```

签名读取 `HYSILENS_KEYSTORE`、`HYSILENS_STORE_PASSWORD`、`HYSILENS_KEY_ALIAS` 和 `HYSILENS_KEY_PASSWORD`。把生成的 `android/app/build/outputs/apk/release/app-release.apk` 保存到本机 `dist/`，从自己的设备安装。首次启动可直接使用包内题库。覆盖已有正式版时需使用相同的包名和签名，且版本代码至少与已安装版本相同。应用会优先使用手机上已导入的资料。

题库原件和自用 APK 保存在个人设备上。公开发布使用默认构建参数，安装后通过「导入 HTML」使用资料。

## 版本管理

- `main` 记录项目基线和合入的改动，开发改动通过分支和 pull request 合入。
- `version.json` 是版本号的唯一来源。首版为 `0.1.0`，Android `versionCode` 为 `1`。每个新发布的 APK 使用递增的 `versionCode`。
- 正式版本为通过验收的指定提交创建 `v<版本号>` 标签，在 [GitHub Releases](https://github.com/NightingaleWK/hysilens/releases) 提供签名 APK。已发布的标签和 APK 保持可追溯。
- 签名材料与本机输入文件保存在仓库之外。正式 APK 通过发布附件交付，自用 APK 保存在本机。

## 项目记录

首版需求、技术设计和验证结果见 [Trellis 项目任务](.trellis/tasks)。

## 开发验证

日常 CI 使用自制的测试资料。开发者可以用 Python 3 和 Node.js 24 在本地检查数据和浏览器流程。

```bash
fixture_root="$(mktemp -d)"
python3 tools/import_content.py --fixture --web-root "$fixture_root"
python3 tools/check_content.py --fixture --web-root "$fixture_root"
python3 -m unittest discover -s tests/content
python3 -m unittest discover -s tests/release
npm ci
npm run check
npm test
npx playwright install chromium
npm run test:browser
```

本机审查学习资料时，可用 `python3 tools/import_content.py --html <学习页.html> --pdf <参考图册.pdf>` 提取资料，再运行 `python3 tools/check_content.py`。原件和本机生成的 `web/data/` 用于核对素材。公开 APK 从使用者选择的文件读取题库。

Android 使用 JDK 17、Android SDK Platform 36、Build Tools 36.0.0 和项目自带的 Gradle Wrapper。配置 SDK 后运行 `./android/gradlew -p android :app:lintDebug :app:assembleDebug`，得到 `android/app/build/outputs/apk/debug/app-debug.apk`。 [签名和发布流程](docs/releases/publishing.md)
