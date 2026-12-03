# Journal - NightingaleWK (Part 1)

> AI development session journal
> Started: 2026-12-03

---



## Session 1: 发布 Hysilens v0.1.0
<!-- trellis-session: v=2 fp=8418da6dab847631 -->

**Date**: 2026-12-03
**Task**: 发布 Hysilens v0.1.0
**Branch**: `main`

### Summary

上线低压电工安全标志 Android 离线学习工具。用户可从 GitHub Releases 下载正式签名 APK，安装后导入手机中的学习 HTML。

### Main Changes

- 实现图册、检索、口述练习、五题抽考和错题续练，将已导入资料与进度保存于本机。
- 以 version.json 管理版本，PR #1 合入 main，发布标签 v0.1.0 固定到受检合入提交。

### Git Commits

| Hash | Message |
|------|---------|
| `33a38e335a69` | feat: implement offline Android safety signs study app |
| `6d2f1ae9221e` | feat: import local study HTML in the public Android app |
| `1210fcd46bc8` | test: open Android 11 picker files with keyboard activation |
| `9d531117a46c` | Merge pull request #1 from NightingaleWK/codex/android-safety-signs-app |

### Testing

- [OK] 恢复版资料验证 226 项及 228 张图。Android 8.0 和 11 通过首次导入、飞行模式练习、重启与覆盖升级。
- [OK] 正式签名 APK 的离线导入通过，匿名下载与受检 APK 逐字节一致。GitHub Actions 运行 47109317562。

### Status

[OK] **Completed**


## Session 2: Hysilens 本机自用 APK 内置题库
<!-- trellis-session: v=2 fp=8b30fcb920cb061d -->

**Date**: 2026-12-03
**Task**: Hysilens 本机自用 APK 内置题库
**Branch**: `codex/local-study-apk`

### Summary

通过本机 Gradle 参数内置现有题库，生成与 v0.1.0 同签名的自用 APK。Android 11 验证首次离线启动和覆盖安装续练。普通构建通过原发布清单校验。

### Git Commits

| Hash | Message |
|------|---------|
| `cd853d32487e` | feat: add local APK with bundled study catalog |

### Status

[OK] **Completed**
