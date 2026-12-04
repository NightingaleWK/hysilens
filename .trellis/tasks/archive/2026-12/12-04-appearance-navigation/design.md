# 外观、作者和滚动设计

## 外观和设置

- 复用现有资料弹窗，页头入口改成「设置」。外观用三项带可读状态的单选控件，作者用普通 HTTPS 链接。首次导入之前也能进入设置。
- 用单独的本机设置保存 `light`、`dark` 或 `system`，页面启动即读。设置与资料和学习进度生命周期独立。偏好读取异常时按系统主题打开，选择失败时给出简短提示。
- 通过 CSS 自定义属性统一界面背景、文字、状态色、焦点、弹窗和底栏，两套外观共用布局。图样与放大图使用适合原图的浅色画布。浏览器用 `matchMedia` 读取系统主题，兼容旧 WebView 的监听方法。
- Android 读取 `Configuration.uiMode` 的夜间位，在当前活动的包内页面完成加载后，通过限定包内 HTTPS origin 的 WebView 消息通道传递当前值，配置变化后继续推送。页面回传最终的浅色或深色状态给原生系统栏。通道只传外观状态，WebView 销毁或换页时关闭。API 23 已提供所需的消息通道，旧系统验证显式白天、夜间，Android 10 起验证跟随系统切换。 [WebView 消息通道](https://developer.android.com/reference/android/webkit/WebView#createWebMessageChannel()) [Android 夜间模式](https://developer.android.com/develop/ui/views/theming/darktheme)
- Android 对来自当前包内页的作者链接使用 `ACTION_VIEW` 打开固定的 `https://nightingalewk.cn/`，由系统处理；缺少浏览器时提示「无法打开网站」。页面资源沿用包内拦截和离线加载边界。 [Android WebView 链接处理](https://developer.android.com/develop/ui/views/layout/webapps/webview)

## 滚动边界

- 应用容器占满可用高度，从上到下放页头、内容滚动区和底栏。底栏与内容为同级，边界回弹留在内容区；原生关闭 WebView 自身的越界效果。使用常规视口高度作旧 WebView 的退路，更新后再使用支持动态视口的单位。
- 页面保存和恢复内容区的滚动位置与焦点。现有题目操作条及后续题本位于屏幕底部可点击区域，使用容器可用空间与安全区。弹窗打开时暂停背后区域的滚动，支持链接、输入框、方向键和系统返回。
- 现有第三个页面路由先沿用错题语义，复习任务接入「错题 / 星标」后才把底栏第三项显示为「复习」。
