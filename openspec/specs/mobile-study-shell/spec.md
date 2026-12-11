# mobile-study-shell Specification

## Purpose

浏览器和 Android WebView 提供同一套离线学习界面，支持逐层返回、本地导入和可访问的手机操作控件。

## Requirements

### Requirement: 一级导航和无障碍操作

简体中文学习界面 SHALL 提供“图册”“练习”“复习”“设置”四个一级页面。标志详情、作答和结果页 SHALL 隐藏一级导航，提供紧凑的返回操作。

#### Scenario: 首次导入前导航

- **WHEN** 尚无可用题库
- **THEN** 用户可以导入资料或访问设置，练习和复习不可用
- **AND** 设置显示当前资料或尚未导入的状态、导入入口、外观选择、作者与项目链接，取得版本信息时显示应用版本

#### Scenario: 在小屏幕阅读和操作

- **WHEN** 学习者将一级页面滚动到顶部或底部
- **THEN** 一级导航保持在原位置
- **WHEN** 在 320 CSS 像素宽、默认字号下打开详情或作答页面
- **THEN** 底部操作区位于正文滚动区之外，作答按钮排成一行，正文末尾可完整滚动到
- **AND** 放大字号时按钮可重排，键盘焦点可见，普通正文及搜索框文本可选择，长按按钮或只读媒体不会出现系统长按覆盖层

#### Scenario: 关闭弹层并返回图册首页

- **WHEN** 学习者在对话框、详情、作答或结果页使用页面返回或 Android 系统返回
- **THEN** 每次只返回一层，恢复上一页、滚动位置及可用的焦点
- **AND** 到图册根页面时，页面向宿主返回 false，Android 结束当前 Activity
- **AND** 若历史项指向已移除的条目或过期轮次，则回到可用页面

### Requirement: 本地 WebView 与单文档读取权限

Android SHALL 从 `https://appassets.androidplatform.net/assets/index.html` 提供学习界面。WebView 资源请求 SHALL 仅允许 GET 包内资源，关闭普通文件和内容 URL 访问。本地导入 SHALL 使用系统文档选择器提供的临时读取授权。

#### Scenario: 离线选择或取消单个文档

- **WHEN** 当前包内首页以打开模式请求选择一个 HTML 文件，未请求拍摄，且没有正在等待结果的选择器
- **THEN** Android 以 `ACTION_OPEN_DOCUMENT` 打开一个系统选择器，限定可打开的文档，接受 HTML 及文档提供程序可能给出的兼容通用 MIME 类型，并把所选 `content:` URI 传给等待中的回调
- **WHEN** 请求不符合条件、另一个选择器已打开、用户取消、结果不是单一内容 URI，或系统没有可用的选择器
- **THEN** 对应回调返回空结果，原题库继续可用，选择器启动失败时在屏幕上提示

#### Scenario: 离线界面加载失败

- **WHEN** WebView 无法加载主文档
- **THEN** 用户看到含重试操作的原生恢复界面
- **AND** 若启动时检测到系统缺少 WebView 提供程序，恢复消息说明这一原因

### Requirement: 设置页外部链接的系统处理

设置页 SHALL 通过普通主框架链接提供作者 NightingaleWK 的个人主页 `https://nightingalewk.cn/` 和项目主页 `https://github.com/NightingaleWK/hysilens`。

#### Scenario: 在 Android 打开允许的目标

- **WHEN** 用户在当前包内首页触发主框架 GET，目标与上述任一 URL 完全一致
- **THEN** Android 使用 `ACTION_VIEW` 和 `CATEGORY_BROWSABLE` 将完整 URI 交给系统
- **AND** 从外部处理程序返回时恢复原设置页，处理程序缺失或被拒绝时仍停留在设置页，并显示错误提示 Toast

#### Scenario: 其他导航或资源请求

- **WHEN** 目标地址不符，或不符合主框架、GET 方法、当前页面或用户手势中的任一条件
- **THEN** Android 不发出外部 Intent，包内资源限制仍然生效

### Requirement: 保存并同步外观

应用 SHALL 默认跟随系统，在 `hysilens.theme` 接受 `light`、`dark`、`system` 三个值，页头循环切换和设置页选择共用同一偏好。浅色和深色下的标志图样 SHALL 均使用中性的浅色底板。

#### Scenario: 切换或恢复外观

- **WHEN** 学习者通过任一控件更换外观
- **THEN** 两处控件立即反映新选择，存储可用时重开应用仍记得选择
- **AND** 跟随系统模式在 Android 读取原生夜间设置，在浏览器使用媒体查询，手动模式保持用户所选外观

#### Scenario: 同步原生界面颜色

- **WHEN** Android 包内页面加载完成
- **THEN** Activity 建立限定包内源的 `hysilens-appearance` 消息端口，发送系统的 `light` 或 `dark` 状态，并仅采用当前页面回复的最终浅色或深色设置调整背景与系统栏对比度
- **AND** 替换或销毁页面时关闭端口，旧端口不能改变当前页面的外观
