# Android 构建与体验交付

正式规范规定验收者能观察到的交付结果。正式发布的操作步骤与异常恢复另见发布手册。[本地体验版](../../../openspec/specs/preview-delivery/spec.md) · [公开安装包](../../../openspec/specs/android-release/spec.md) · [正式发布与恢复](../../releases/publishing.md)

## 准备工作

使用 JDK 17、Android SDK Platform 36、Build Tools 36.0.0 与仓库自带的 Gradle Wrapper。配置好 JAVA_HOME 和 ANDROID_HOME。本机已缓存这些工具，开发者可复用自己的缓存。保留原有 debug 签名环境。迁移验收机使用 `ANDROID_USER_HOME=~/.cache/hysilens-android/user` 对应的本机目录。核对已有体验记录的 signerSha256，避免切换 Android 用户目录导致生成另一张证书。

Android 构建只从 web/ 选择五个运行文件，复制根 LICENSE 并生成 app-version.json。默认构建可用以下命令检查。

```bash
python3 tools/version.py check --against-git-tags
./android/gradlew -p android :app:lintDebug :app:assembleDebug
```

## 本地体验包

1. 在本机找到经核准的完整 UTF-8 学习 HTML。学习输入、APK 和本机构建记录放在 Git 忽略目录。确认 dist/preview-builds.jsonl、已有 APK 和已送达的最高编号。跨版本连续分配下一号，保留原编号记录。
2. 对共享的 dist/.preview-build.lock 持有排他锁至分配、构建、验包、写入记录结束。用绝对路径指定本地资料，并传入本次分配的调试编号。已有成品文件不得被覆盖。
3. 从 android/app/build/outputs/apk/debug/app-debug.apk 复制本次候选供验包。用 Build Tools 的 aapt dump badging 检查包名、版本、构建号、最低系统和权限。用 apksigner verify --verbose --print-certs 与上次证书比对。读取成品 ZIP，逐一比对五个 Web 文件、LICENSE 和完整 HTML 的字节，核对 app-version.json、唯一资产及资源清单。
4. 从实际包内资产用全新资料存储启动，核对核心与全部题量。项目现用资料应显示核心 60 项、全部 226 项。覆盖场景须保留原先自行导入的资料。随后在同一工作区去掉 studyHtml 重建默认包，核对公开资产清单，确保可选输入未残留。
5. 在 dist/ 写入已确认的 `hysilens-v<基准版本>-preview.<编号>.apk`，向 preview-builds.jsonl 追加记录，字段见体验版规范。commit 取实际 checkout，runtimeDirty 标示本地运行代码相对该提交的变动。webAssetsSha256 使用 tools/release_manifest.py 的 runtime_assets 与 web_assets_digest。向验收者给出 APK 文件链接和编号。

在持锁的 shell 中，将下列变量设为本机实际值后执行。

```bash
./android/gradlew -p android \
  "-PstudyHtml=$hysilens_study_html" \
  "-PdebugVersionCode=$hysilens_preview_code" :app:assembleDebug
```

Gradle 的可选资料输入也能用于个人授权范围内的本地 release 变体。历史上曾用它验证同包名同签名的覆盖安装。日常体验交付使用调试变体；GitHub 的手动 Release 使用默认资料输入和正式签名。

## Android 回归

使用隔离模拟器，指定其 adb serial。冒烟脚本会安装 APK、改变飞行模式并操作测试应用。正常 CI 使用 API 26 的 google_apis 镜像和 API 30 的 default 镜像。Android 8 要有可用的 WebView provider。查看脚本失败输出中的 dumpsys webviewupdate 和 logcat。

```bash
python3 tools/make_import_fixture.py "$hysilens_tmp/hysilens-smoke.html"
python3 tests/release/android_smoke.py --serial "$hysilens_serial" \
  --package io.github.nightingalewk.hysilens.debug \
  --apk "$hysilens_default_apk" --import-html "$hysilens_tmp/hysilens-smoke.html" \
  --upgrade-apk "$hysilens_higher_code_apk"
```

检查带题库的全新安装时，指定体验 APK 并省略 --import-html。只有验证同 versionCode 的本机签名覆盖才使用 --allow-same-version-upgrade。Android 11 的 DocumentsUI 用键盘焦点定位目标文件再按 Enter，系统选择结果是导入 URI 的唯一来源。验收涉及外观或外链的改动时，在可用的 Android 8 和 11 镜像检查外观切换、两个设置链接交给外部浏览器的完整 URI，以及系统返回恢复设置页。涉及旧进度时，从旧版已评分的题目覆盖升级，确认已揭晓的题和错题列表保持。

## 已核对的发布约定差异

| 原约定 | 现有实现及验收 | 迁移处理 |
| --- | --- | --- |
| 下次正式发布 versionCode 加一 | tools/version.py 检查正整数与严格递增，允许跨号 | 维持加一的人工准备规则，工具通过不能单独证明符合该规则。 |
| 早期自用签名 Release 可以安装内置资料，后续体验交付使用调试包名 | Gradle 两个变体都接受 studyHtml。公开工作流省略该属性并验证资产白名单；后续体验版连续使用调试证书 | 将早期同签名覆盖保留为历史兼容用例，现行体验编号和权限按正式规范。 |
| v0.1.0、v0.2.0 当时的签名包按当时资产清单获验，最近项目链接任务新增根项目许可 | 当前 PrepareWebAssets 复制 LICENSE；verify_apk 对它缺失、重复或内容不同报错 | 在新候选的公开与体验资产核对中加入许可证。历史已发布字节和原验收记录按原版本保留。 |
