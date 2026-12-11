# android-release Specification

## Purpose

规定公开 Android 安装包的身份、资料边界、签名、发布授权和可复验的交付结果，使验收者能够独立核对核准源码、草稿与公开下载是否对应同一份成品。

## ADDED Requirements

### Requirement: 正式安装与覆盖升级的身份

公开 APK MUST 使用包名 `io.github.nightingalewk.hysilens` 和已核准的单一签名证书，支持最低 API 26。正式版本和正式 Android versionCode 由核准提交的 `version.json` 决定。学员在同包名、同签名、同一 Web 资产来源上覆盖升级后 SHALL 能继续使用已有资料和进度。

#### Scenario: 验收新的正式版本

- **WHEN** 团队准备下一个正式版
- **THEN** 采用主、次、修订三段稳定版本号，正式 versionCode 从上次正式发布值加一。APK manifest 与 `assets/app-version.json` 的版本和构建号一致，已发布版本的构建号保持原值。

#### Scenario: 只有部分签名设置

- **WHEN** Gradle 收到密钥文件、密钥库口令、别名或私钥口令，但四项未全部填写
- **THEN** 配置失败。正式成品验证还须通过 apksigner 并且恰好匹配核准证书。

### Requirement: 公开 APK 的资产清单

公开 APK MUST 仅包含核准的应用资产，学习资料由使用者从手机自行选择。APK MUST 可离线运行且不得请求联网、广泛外部存储或读取媒体权限。项目代码和文档的 MIT 许可不扩展到学习资料、第三方素材及依赖。

#### Scenario: 核对公开 APK 的实际资产

- **WHEN** 检查公开成品
- **THEN** 在 assets 下逐字节核对源码中的 app.js、catalog.js、engine.js、index.html、style.css 和根 LICENSE，各仅有一份。另有唯一的 app-version.json，构建工具可生成各至多一份 dexopt/baseline.prof 和 dexopt/baseline.profm。多余文件、上述文件重复、源码不符、夹带 data 目录或内置题库均拒绝发布。

#### Scenario: CI 使用自制资料

- **WHEN** CI 构建公开候选
- **THEN** Git 跟踪 web/data 会使检查失败。CI 在临时目录生成合成 HTML，通过模拟器上的系统选择器导入，验证飞行模式练习、返回、停止进程后续练和高版本覆盖安装。签名后的实际候选也要验包并通过离线导入与练习。

### Requirement: 正式发布授权与中断恢复

正式 Release MUST 经用户明确安排，在 NightingaleWK/hysilens 的 main 上手动发起。签名与公开前 SHALL 分别检查同一已核准源码、版本和附件。构建时只向签名步骤提供所需密钥，发布步骤使用经校验的原成品。

#### Scenario: 发布前置检查

- **WHEN** 手动发起 Release 并传入 version 和 expected_sha
- **THEN** 要求 SHA-256 Git 对象格式及完整的 64 位小写十六进制提交号。核准、dispatch、实际 checkout 与远端 main 提交全部相同。正式版本和发布说明必须就绪，目标 v 标签及同名 Release（含草稿）须可确认为尚未存在。条件失败或查询失败时停止，常规 CI 则仅校验不可变的事件提交，允许排队期间远端前移。

#### Scenario: 草稿与公开下载

- **WHEN** 已签名并验收的 APK 准备公开
- **THEN** 新标签 `v<version>` 指向核准提交。草稿包含且仅包含 `hysilens-v<version>.apk`、SHA256SUMS、provenance.json。溯源文件记录包名、版本、versionCode、提交、运行号、APK 和证书 SHA-256，以及按资产路径排序的五个 Web 文件路径与摘要所得的整体摘要。公开前回下载草稿附件逐字节比对并复核标签。公开后匿名回下载并比对三份附件。

#### Scenario: 已有标签、草稿或已公开版本

- **WHEN** 发布途中断或发现版本已占用
- **THEN** 保全标签、原工作流的签名产物和已有附件。核准提交与字节一致才可按恢复流程给草稿补传缺件，经重新下载核对后公开。遇到冲突先调查；公开后下载验证可单独重跑，错误成品以新版本修复。
