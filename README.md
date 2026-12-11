# Hysilens · 电工安全标识练习

面向低压电工证备考的 Android 离线学习工具。图册默认显示核心标志，可查看两个标准的对应图样。练习可选题库、顺序或随机背诵、自定题量抽考，也能通过题本跳题，在本机续练。正式 APK 通过 [GitHub Releases](https://github.com/NightingaleWK/hysilens/releases) 交付。

## 手机上使用

Android 8.0 或更新系统可安装。体验版首次打开即可进入图册。正式版首次使用时，通过「导入 HTML」选择手机上的《低压电工安全标志_离线背诵与抽考.html》。打开图册详情后，可在底栏翻题、打开题表、收藏和标记掌握。「复习」汇集答错的题和已收藏的标志。底部「设置」可更换学习资料，右上角图标可快速切换外观。学习功能可离线使用。

## 版本管理和安装包命名

| 类型 | 文件名 | 用途 |
| --- | --- | --- |
| 本地体验版 | `hysilens-v<基准版本>-preview.<构建号>.apk` | 每次实施任务完成时随完成说明交付。内置最终界面和完整题库，保存在本机 `dist/`，供用户验收。 |
| 正式版 | `hysilens-v<正式版本>.apk` | 以正式应用签名，通过 GitHub Releases 交付。首次使用通过文件选择器导入资料。 |

- `main` 记录已合入的项目基线。开发改动通过分支和 pull request 合入，开发分支上的最终改动可直接构建体验版。
- `version.json` 记录正式版本和正式 Android `versionCode`。正式版本依次用主版本、次版本和修订版本表达不兼容变更、兼容新功能和修复。下一次正式发布将正式 `versionCode` 加一，并为通过验收的提交创建 `v<正式版本>` 标签。
- 体验包沿用 `version.json` 的基准版本，构建号另从 `1000` 开始逐包递增，基准版本变化时接着编号。构建号也是体验包的 Android `versionCode`。例如 `hysilens-v0.2.0-preview.1000.apk` 以 `0.2.0` 为基准，体验构建号为 `1000`。
- 体验版使用固定的调试包名和本机签名，可在同一签名下覆盖较早的体验版。已在手机上导入的资料优先使用。体验包、题库原件和构建记录保存在个人设备。 [体验包构建与验收规则](docs/workflow/engineering/android-build.md)

## 项目记录

正式行为和验收场景见 [OpenSpec 规范](openspec/specs)。新需求或续办已有变更，从 [开发流程](docs/workflow/README.md) 开始。首版需求、历次设计、验证结果和历史资料恢复方式见 [迁移索引](docs/workflow/history.md)。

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

## 开源许可

本项目的代码和相关文档采用 MIT 许可。题库原件、第三方素材和依赖沿用各自的授权。 [MIT 许可全文](LICENSE)
