# 项目导航与主题编辑

[文档](../README.md) · [打开示例](../../index.html#project) · [交互测试](../../tests/studio-project.browser.mjs)

## 工作区

左侧导航器列出五份内存文件。用底部过滤框查文件名，用上方筛选切换全部、已修改和有校验问题的文件。文件行支持右键操作，编辑区保留浏览器的文字菜单。

顶栏按用途分组。缩小窗口时，字号组最先收入「更多」，运行按钮最后收起。运行只检查示例配置。刷新会清空所有修改。

## 操作检查

1. 展开 Themes，单击文件，再改选另一份。新文件替换临时标签。双击标签、编辑文件，或从右键菜单选择“在标签页中保留”，可以并排保留多个标签。用左右键切换，用 Delete 关闭。关闭标签保留本页草稿。方向按钮维护最多 64 个导航位置。
2. 右键、Shift+F10、触屏长按或点按行尾省略号打开文件菜单。菜单直接支持打开、固定标签、格式化和还原对应的示例。还原会丢弃该示例在当前页面中的改动。
3. 修改主题 JSON 中的颜色、标题、圆角、封面、强度和通知开关。预览中的强调色、强度和开关可以回写 JSON。预览操作提交时按字段顺序重新排版。封面仅接受随包提供的 coast、night、sun。格式错误时保留该文件上一次有效预览并停用预览输入。
4. 点运行或按 Command+Enter、Control+Enter 校验五个文件。控制台列出此次运行结果，点击结果切换到文件。改完后再次运行以刷新日志。示例仅进行 JSON 解析和字段校验，不会访问工程目录、执行输入或提交网络请求。刷新页面丢弃会话。
5. 折叠或迅速反向切换左右面板和控制台。窄屏上项目导航器和画布从两侧分开出现，按 Escape 返回入口。先关闭浮动菜单再关闭面板。宽度和布局条件由网页空间决定，手机为响应式演示。
6. 调大或调小编辑字体。编辑器使用平台等宽字体，界面和路径各用独立样式。输入由原生文本框处理，语法颜色由只读文本镜像呈现。使用系统强制颜色时直接显示原生文本。每份草稿上限 8,192 个 UTF-16 码元，最多强调前 128 个词法单元。动画由面板或控件的状态变化触发，基础档和减少动态效果均停用位移动画。

## 验证材料

执行 `pnpm build` 后运行 `pnpm test:browser --case=studio-project --visual`。三个引擎都执行交互检查，Chromium 另测两种外观的自动化无障碍规则和触屏事件。截图按引擎写入 `artifacts/studio/`。

浅色工作区 `artifacts/studio/project-chromium-light.png` · 深色工作区 `artifacts/studio/project-chromium-dark.png` · 桌面右键 `artifacts/studio/project-chromium-menu.png` · 控制台 `artifacts/studio/project-chromium-run.png` · 触屏长按 `artifacts/studio/project-chromium-long-press.png` · 移动画布 `artifacts/studio/project-webkit-canvas.png` · 320 像素窄屏 `artifacts/studio/project-firefox-small.png`
