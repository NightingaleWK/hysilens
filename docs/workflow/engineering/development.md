# 开发与回归

## 模块职责

- web/catalog.js 读取静态 HTML 和 IndexedDB。手工选取资料后先 importFile，再等待 replace 事务完成，随后更新视图。包内文本经同一 parseHTML 校验，启动时按资料来源的优先级读取。
- web/engine.js 负责 decodeBank、关联索引、筛选和队列、旧进度迁移与 reduce。浏览器和 WebView 共用学习逻辑。新的原始字段在资料入口解码并规范化，界面和练习共用这些结果。题目以永久 ID 和当前轮次 token 标识，提交 grade 前保留该轮上下文。
- web/app.js 和 web/style.css 管理页面及 `#main` 的滚动与焦点。列表详情历史保留有序的 detailIds 和 detailIndex；翻页替换当前历史项，原生系统返回使用 window.hysilensBack() 的布尔结果。导航和揭晓权限的验收以产品规范为准。
- Android 的 MainActivity 与 PrepareWebAssets 负责系统文件选择、受限站外跳转、WebView 来源与外观端口、版本和许可打包。版本、资产白名单、签名及进度兼容分别从定义处检查，再沿构建、安装和启动的路径验实际结果。
- tools/import_content.py 和 tools/check_content.py 独立核查本地资料。检查同类转换前，用 rg 找已有解析器、字段读取、枚举和测试。跨层改字段时追踪输入、校验、持久化、恢复和显示，检查所有使用者并验证失败后能恢复。复用已有校验和状态转换，避免同一规则在界面、工具和 Android 各自演变。

## 资料与测试

默认 CI 只使用自制资料。用独立临时目录生成测试数据，不替换现有 web/data/。本机审查完整资料用 --html、--pdf（可选）或经单独核实的 --reconstructed-json。importer 先暂存并校验整个生成目录，失败时保留原目录。Python、浏览器和 Android 系统选择器的验证分别覆盖不同边界。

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

Node 24 与锁文件版本见 CI。需要实测完整资料时，给浏览器测试指定 `HYSILENS_FULL_QA_HTML=/绝对路径/资料.html`，记录该用例是否实际执行。检查初次导入、取消、替换失败/成功、包内数据与已保存资料切换、存储错误重试，以及停止进程后的恢复。学习逻辑变更涵盖旧 v1 进度、不同队列规模、跳题和重复评分、错题和收藏、撤销清理；交互变更用窄屏、键盘与 WebView 长按检查底栏、题面、焦点和输入。Android 验收方法见[构建与体验交付](android-build.md)。

变更前按范围核对正式验收场景。[资料导入](../../../openspec/specs/catalog-import/spec.md) · [图册浏览](../../../openspec/specs/catalog-browsing/spec.md) · [练习与复习](../../../openspec/specs/practice-review/spec.md) · [移动端界面](../../../openspec/specs/mobile-study-shell/spec.md)
