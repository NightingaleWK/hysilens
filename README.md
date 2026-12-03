# Hysilens · 电工安全标识练习

面向低压电工证备考的 Android 离线学习工具。图册默认显示核心标志，支持看图口述、随机自评、错题复习和本机续练。正式 APK 通过 [GitHub Releases](https://github.com/NightingaleWK/hysilens/releases) 交付。

## 手机上使用

在 Android 8.0 或更新的系统上安装 APK。首次打开后选择「导入 HTML」，从手机文件中选取已有的《低压电工安全标志_离线背诵与抽考.html》。导入后图册、练习、错题和进度均在本机离线使用。通过应用内「资料」可以更换本地学习页。

## 版本管理

- `main` 记录项目基线和合入的改动，开发改动通过分支和 pull request 合入。
- `version.json` 是版本号的唯一来源。首版为 `0.1.0`，Android `versionCode` 为 `1`。每个新发布的 APK 使用递增的 `versionCode`。
- 正式版本为通过验收的指定提交创建 `v<版本号>` 标签，在 [GitHub Releases](https://github.com/NightingaleWK/hysilens/releases) 提供签名 APK。已发布的标签和 APK 保持可追溯。
- 签名材料与本机输入文件保存在仓库之外，构建产物通过发布附件交付。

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

本机审查学习资料时，可用 `python3 tools/import_content.py --html <学习页.html> --pdf <参考图册.pdf>` 提取资料，再运行 `python3 tools/check_content.py`。原件和本机生成的 `web/data/` 用于核对素材。Android 端在安装后从用户选择的文件读取题库。

Android 使用 JDK 17、Android SDK Platform 36、Build Tools 36.0.0 和项目自带的 Gradle Wrapper。配置 SDK 后运行 `./android/gradlew -p android :app:lintDebug :app:assembleDebug`，得到 `android/app/build/outputs/apk/debug/app-debug.apk`。 [签名和发布流程](docs/releases/publishing.md)
