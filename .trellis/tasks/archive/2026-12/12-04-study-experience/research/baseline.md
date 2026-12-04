# 现有实现和题库核查

## 当前行为

下表记录提交 `4e7f8af` 的行为和源码行号。

| 项目 | 项目证据 |
| --- | --- |
| 图册与练习共用筛选 | [web/app.js](../../../../../../web/app.js#L125) 的 `currentScope` 读图册筛选。`practice` 和 `startRun` 用它确定练习范围，调整按钮把人带回图册。 |
| 错题及累计统计 | [web/engine.js](../../../../../../web/engine.js#L124) 的快照只有筛选、互斥标记和最近一轮。评分在 [web/engine.js](../../../../../../web/engine.js#L210) 写入 `known` 或 `wrong`。图册可以手动放入错题。历史轮次已被覆盖，旧快照无法还原完整累计次数。 |
| 跳题 | [web/engine.js](../../../../../../web/engine.js#L146) 用本轮作答条数推导当前题。切到非连续题需要单独记录当前位置，系统返回由 [web/app.js](../../../../../../web/app.js#L464) 及 Android 回调联动。 |
| 对照 | [web/engine.js](../../../../../../web/engine.js#L93) 的 `legacy` 等价于 E 编号，[web/app.js](../../../../../../web/app.js#L289) 把每条 `links` 都放到「对应图样」。 |
| 布局和 Android | [web/style.css](../../../../../../web/style.css#L18) 用文档滚动，[底栏](../../../../../../web/style.css#L471) 固定于 WebView 视口。[MainActivity](../../../../../../android/app/src/main/java/io/github/nightingalewk/hysilens/MainActivity.java#L229) 拦截非包内 URL，[原生主题](../../../../../../android/app/src/main/res/values/styles.xml#L3) 为浅色。 |

## 本机题库实查

用 `HysilensCatalog.parseHTML` 读取 `.reference/reconstruction/` 中本机使用的 HTML，再按编号前缀和去重后的 `links` 统计。HTML 及图样在本机忽略目录。

| 项目 | 实查结果 |
| --- | --- |
| 全部、核心、新版专题 | 分别 226、60、77 个条目。新版专题按「新增」「图样修改」「名称变更」取并集。 |
| 2025 年版与 2013 年版双向链接 | 47 条去重关系，94 个条目。来源字段分别为 GB 2894—2025 与 GB/T 29481—2013。 |
| 2013 年版缺少 2025 年版对应项 | 33 个。例如 E3-02「接机壳」。在来源筛选中可检索。 |
| 补充关联 | 5 条 F 编号指向 G 或 E 的单向链接，例如 F-04「止步，高压危险！」关联 G1-07「当心触电」。`flags` 写有「式样示意·非原图」。 |
| 名称变化 | E4-07「当心微波」关联 G1-30「当心非电离辐射」。两边各有原名称和来源。 |
| 一个编号有多图 | G4-01「安全出口」和 E2-13「禁止触摸」各有两张图。 |
| 范围并集 | 核心或新版 115 题，核心或对照 127 题，新版或对照 152 题，三个范围合选 173 题。 |

## 验证基线

- 已运行 `npm run check`、`npm test` 和带 `HYSILENS_FULL_QA_HTML` 的 `npm run test:browser`。语法检查、10 项单元测试和 10 项浏览器用例通过。当前环境缺少 Chromium 依赖，将 `libnspr4`、`libnss3`、`libasound2t64` 下载并解包到临时目录，通过 `LD_LIBRARY_PATH` 完成测试。
- 前一任务在 Android 8.0 的 WebView 69 以及 Android 11 的 WebView 83 验证了导入、抽考、系统返回、进程恢复、覆盖升级。[原版验证](../../12-03-android-safety-signs-app/verification.md#本机验证)
- 本轮运行验收需加入暗色切换、底栏触摸回弹、外链、跳题后重复评分和旧进度迁移，实库验收以本地 HTML 为准。
