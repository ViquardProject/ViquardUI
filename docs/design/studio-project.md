# 项目导航与主题编辑

[打开本地项目场景](../../index.html#project) · 交互回归 `tests/studio-project.browser.mjs`

## 参考和取舍

- 本轮第二张参考图中的顶部图标按用途共享一块玻璃。窗口名、路径、行列状态直接排在界面上。项目导航器和编辑器之间使用细分隔线。图中的 macOS 窗口控制、外层桌面和个人项目名不进入画廊。
- [WWDC26 · What’s new in Xcode 27](https://developer.apple.com/videos/play/wwdc2026/258/?time=61) 演示了历史导航和编辑器选项移到顶栏后的工作区。场景保留前进、后退、画布、控制台、格式化和字号工具。空间不足时，字号组最先收入“更多”，运行按钮最后收起。
- [WWDC25 · Build an AppKit app with the new design](https://developer.apple.com/videos/play/wwdc2025/310/?time=83) 介绍按功能分组的工具栏和非交互信息的边界。钢蓝色导航面、编辑区和右侧预览分区贴边。工具组、弹出菜单和可交互筛选控件使用更明显的轮廓。预览内的封面和颜色来自示例主题。
- [配置 Xcode 项目窗口](https://developer.apple.com/documentation/xcode/configuring-the-xcode-project-window) 和 [管理项目文件](https://developer.apple.com/documentation/xcode/managing-files-and-folders-in-your-xcode-project) 说明编辑区、导航器、画布及下方调试区的用途。文件名过滤框留在导航器底部，上方可切换全部、已修改和有校验问题的文件。
- [Xcode essentials](https://developer.apple.com/videos/play/wwdc2024/10181/) 示范临时标签、双击保留、按住 Option 关闭其他标签以及从跳转栏选择邻近文件。本例按这些手势管理内存中的标签。[上下文菜单规范](https://developer.apple.com/design/human-interface-guidelines/context-menus) 建议命令针对当前对象。仅在文件行接管右键，保留编辑器原生文字菜单。

## 操作检查

1. 展开 Themes，单击文件，再改选另一份。新文件替换临时标签。双击标签、编辑文件，或从右键菜单选择“在标签页中保留”，可以并排保留多个标签。用左右键切换，用 Delete 关闭。关闭标签保留本页草稿。方向按钮维护最多 64 个导航位置。
2. 右键、Shift+F10、触屏长按或点按行尾省略号打开文件菜单。菜单直接支持打开、固定标签、格式化和还原对应的示例。还原会丢弃该示例在当前页面中的改动。
3. 修改主题 JSON 中的颜色、标题、圆角、封面、强度和通知开关。预览中的强调色、强度和开关可以回写 JSON。预览操作提交时按字段顺序重新排版。封面仅接受随包提供的 coast、night、sun。格式错误时保留该文件上一次有效预览并停用预览输入。
4. 点运行或按 Command+Enter、Control+Enter 校验五个文件。控制台列出此次运行结果，点击结果切换到文件。改完后再次运行以刷新日志。示例仅进行 JSON 解析和字段校验，不会访问工程目录、执行输入或提交网络请求。刷新页面丢弃会话。
5. 折叠或迅速反向切换左右面板和控制台。窄屏上项目导航器和画布从两侧分开出现，按 Escape 返回入口。先关闭浮动菜单再关闭面板。宽度和布局条件由网页空间决定，手机为响应式演示。
6. 调大或调小编辑字体。编辑器使用平台等宽字体，界面和路径各用独立样式。输入由原生文本框处理，语法颜色由只读文本镜像呈现。使用系统强制颜色时直接显示原生文本。每份草稿上限 8,192 个 UTF-16 码元，最多强调前 128 个词法单元。动画由面板或控件的状态变化触发，基础档和减少动态效果均停用位移动画。

## 验证材料

在工程根目录构建后执行 `pnpm test:browser --case=studio-project --visual`。三引擎运行交互路径，Chromium 额外检查两种外观的自动化无障碍规则和触屏事件。下列图片来自网页演示。Apple 资料和用户给出的截图用于设计对照，没有测量原生 Xcode 的动画时间或十年前电脑的帧率。

浅色工作区 `artifacts/studio/project-chromium-light.png` · 深色工作区 `artifacts/studio/project-chromium-dark.png` · 桌面右键 `artifacts/studio/project-chromium-menu.png` · 控制台 `artifacts/studio/project-chromium-run.png` · 触屏长按 `artifacts/studio/project-chromium-long-press.png` · 移动画布 `artifacts/studio/project-webkit-canvas.png` · 320 像素窄屏 `artifacts/studio/project-firefox-small.png`
