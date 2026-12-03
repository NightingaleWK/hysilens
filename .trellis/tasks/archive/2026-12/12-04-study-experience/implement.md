# 实施与联验

1. 确认用户已审批本次规划，依次启动 [外观与导航](../12-04-appearance-navigation/implement.md)、[图样对照](../12-04-sign-comparison/implement.md)、[练习与复习](../12-04-practice-review/implement.md)。
2. 衔接三项改动后走一遍从图册对照、选题、错题和星标到题本恢复的链路。对照题的图册视图和练习范围都要使用同一批配对。
3. 运行 `npm run check`、`npm test`、`npm run test:browser`、`python3 -m unittest discover -s tests/content` 和 `python3 -m unittest discover -s tests/release`。用 `HYSILENS_FULL_QA_HTML` 加跑完整本机资料。
4. 运行 `./android/gradlew -p android :app:lintDebug :app:assembleDebug`，验证 Android 8 与 11 的 WebView、本机资料进程恢复和覆盖安装。可用较新系统补验系统栏、安全区和系统主题切换。
5. 记录视觉回归、原生链接和触摸实测的证据及环境局限。核对每项父任务验收，补项目规范中的新行为，按项目流程收尾。

需要重点核对的文件是 `web/app.js`、`web/engine.js`、`web/style.css` 和 `MainActivity.java`。分阶段验证，可单独定位布局、题库关系和学习记录的回归。
