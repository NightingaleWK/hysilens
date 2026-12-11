# 产品条款迁移核对

迁移前提交为 `bd5d0ebaa7bbf88c51b94b4f27261a9f9629204f3885d0c243049071f5b6faf5`。下表的旧文档均可在该提交按原路径读取。任务名指 `.trellis/tasks/archive/2026-12/<任务名>/`。检查本地 Git 可达分支和标签时，未发现早期 OpenSpec 规范或变更记录。

| 原约定及来源 | 当前实现和核对依据 | 迁移裁决或适用条件 |
| --- | --- | --- |
| `.trellis/spec/frontend/offline-study-app.md` §3 写 32 MiB，即 33,554,432 字节。 | `web/catalog.js` 的 `readFile` 检查字节数，上限为 32,000,000。迁移时用真实 Chromium 的 File、FileReader 和合成 9 项 HTML 测试，32,000,000 字节可导入。32,000,001、33,554,432 和 33,554,433 字节均提示超过 32 MB。 | 用户于本次迁移明确选择当前上限，含边界 32,000,000 字节。见 [Catalog import](../../openspec/specs/catalog-import/spec.md)。 |
| 首版 `12-03-android-safety-signs-app/{design.md,public-import.md}` 区分本地完整资料审查与手机手动导入。`12-03-private-study-bank` 又加入可选内置题库。 | `tools/import_content.py` 和 `tools/check_content.py` 校对完整固定版本及合成样本。`web/catalog.js` 和 `web/engine.js` 按 schema 接受有效的小题库。手动导入会解码每张不同的内嵌图片，内置题库启动调用静态解析。 | 固定计数仅用于核对 2026-12 的完整资料。先成功读取存储才决定是否加载包内资料。读失败须保留恢复机会。见 [Catalog import](../../openspec/specs/catalog-import/spec.md)。 |
| 首版的来源筛选含 80 个 E 系条目，资料分层中另有 43 个“对照”。`12-04-sign-comparison` 以显式 G/E 关联定义新旧对照。 | `web/engine.js` 的 `indexRelations` 在列表中按连通分组，详情只比较直接相连的版本。单向边有效，双向边合并，F 系只作相关条目。同一条版本需同时命中筛选与搜索。 | 完整资料有 47 组、94 个可选版本。保留 E 来源及分层筛选，不用它们代替对应关系。见 [Catalog browsing](../../openspec/specs/catalog-browsing/spec.md)。 |
| 首版随图册范围抽最多五题。`12-04-study-experience`、`12-04-practice-review` 改为独立选择范围和题量。 | `practiceIds` 按永久 ID 取并集，`createRun` 固定队列。背诵和两种复习有顺序/随机两种，抽考默认五题并以实际池大小为限。 | 完整资料核心与新版并集 115 个 ID。旧轮次可继续，替换进行中的一轮须确认。见 [Practice and review](../../openspec/specs/practice-review/spec.md)。 |
| 首版答对即移出错题。`12-04-practice-review` 对错题与星标分别提供“清除已答对”及撤销。早期允许在题面、列表等入口收藏。 | `12-04-study-navigation-polish` 收敛到详情底部唯一收藏入口。当前 `grade` 更新掌握、累计结果并在答错时加入错题，手动切换掌握只改该标记。 | 保留当前列表独立清除、撤销与累计次数。揭晓后可经详情收藏，题目未揭晓时只显示题面。见 [Practice and review](../../openspec/specs/practice-review/spec.md) 与 [Catalog browsing](../../openspec/specs/catalog-browsing/spec.md)。 |
| `offline-study-app.md` §3、§7 要求本机恢复、换资料核对 ID 和用 v1 快照回退。 | `web/engine.js` 的 `migrateRun`、`restoreRun`、`reconcileState` 和 `web/app.js` 的 `readProgress` 区分题库读取、进度读取和写入失败。新题库可删除未抽中的候选 ID，但缺少实际排队的题则放弃该轮。 | 仅在缺少 v2 时迁入 v1，仅计入旧轮次可确认的成绩，保留 v1 的原始字节。见 [Practice and review](../../openspec/specs/practice-review/spec.md)。 |
| `12-04-appearance-navigation` 初版采用页头设置及三个底栏入口。`12-04-study-navigation-polish` 确立四个一级入口、详情题表和单行作答操作。 | `web/app.js` 在打开列表详情时保存可见 ID 和位置。切换至列表外的版本会保留翻页锚点。翻页替换当前详情历史，返回时恢复来源页。旧的 settings 弹层历史项有可用的回退页。 | 图册、练习、复习、设置为一级页面，次级页和弹层按层返回。320 CSS px 默认字号的一排操作、大字重排、焦点、可编辑文本和长按反馈均属验收范围。见 [Mobile study shell](../../openspec/specs/mobile-study-shell/spec.md)。 |
| `.trellis/spec/backend/android-build-release.md` §§3–6 与 `12-04-mit-project-link` 规定 Android 选择文档、主题同步及两个外部去向。 | `MainActivity.java` 校验现用包内页面、请求模式、单文档、URI 及回调。外链仅由用户操作的主框架 GET 交给系统。外观端口限定包内源和当前页面，加载失败可重试。 | 保留临时授权、取消/失败、目标缺处理器等条件。Android 8.0 / 11 的历史原生验证见 `12-04-study-experience/verification.md`、`12-04-mit-project-link/verification.md`。见 [Mobile study shell](../../openspec/specs/mobile-study-shell/spec.md)。 |

## 可复核的证据

- 导入语法、记录兼容性和来源检查可在 [解析测试](../../tests/web/catalog.test.cjs) 与 [资料工具测试](../../tests/content/test_catalog.py) 核对。字节边界实测使用后缀为 `.html`、MIME 为 `text/html` 的合成文件，末尾以 ASCII 空格填充到指定字节数，调用浏览器中的 `HysilensCatalog.importFile`。
- 选题、评分幂等、v1 迁移与更换题库的边界见 [引擎测试](../../tests/web/engine.test.cjs)。四个入口、详情翻页复位、错误恢复、大小字号、完整资料条件用例见 [浏览器测试](../../tests/web/browser.test.cjs)。系统选择器、系统返回、进程终止和覆盖升级由 [原生冒烟工具](../../tests/release/android_smoke.py) 独立覆盖。
- 实现时正式材料的来源、恢复版与历史交付件的差别，记录在 `12-03-android-safety-signs-app/verification.md`。本地版本符合该版计数不能证明它与未找回的历史下载字节相同。
