# 本机自用 APK 实施与验收

## 顺序

1. 从当前 `main` 准备工作分支。在 `web/app.js` 接入包内默认资料，复用现有解析、启动和状态恢复代码。把可选的本机 HTML 输入接入 `android/app/build.gradle`，保留普通构建的资产清单。
2. 用 `tools/make_import_fixture.py` 生成自制 HTML。针对首次启动直接打开图册、已导入资料优先、缺少内置文件时能导入，补齐必要的浏览器回归。需要时扩展 `tests/release/android_smoke.py`，使已有脚本也能检查预装资料的首次启动。
3. 准备项目原有的 JDK 17、Android SDK Platform 36、Build Tools 36.0.0。用真实本机 HTML 构建并签名，在包中复算学习文件摘要、核对题量图量以及应用证书和包名。将经过核验的安装包保存到本地 `dist/`。充分利用现有的本机签名材料，签名参数仅由受保护的本机配置传入构建。
4. 用本机模拟器验证全新安装后断网直接刷题。从已发布的 v0.1.0 生成已有资料和错题的场景，再覆盖安装自用包，验证恢复练习。若覆盖升级未通过，核对应用身份、证书和版本，以保留既有安装数据为前提修正。
5. 同一工作区切回普通 APK 构建。使用现有资源清单校验确认只有标准资产，核对题库和自用包均被 Git 忽略。把本机生成步骤和产物路径补入项目说明，记录验证结果和后续可重复使用的构建方式。

## 开发验证

```bash
npm ci
npm run check
npm test
npm run test:browser
python3 -m unittest discover -s tests/content
python3 -m unittest discover -s tests/release
```

按 [技术方案](design.md) 执行自用 APK 与普通 APK 的构建和切换验证。签名、公开版资产清单和最低 Android 版本以 [项目发布规范](../../../../spec/backend/android-build-release.md) 为基线。
