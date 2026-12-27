# 文稿编辑

[进入文稿](../../index.html?theme=dark#document) 后，直接修改标题、正文，再点击工具栏的画笔。选择正文时调整字号、字距、缩进、行距或首字下沉，标题保持原样。点击文稿图标调整方向、页边距及纸张底色。屏幕变窄后，可在“更多”中找到选择模板、更换插图、缩放等操作。

## 从 Pages 到网页

- 用户第三张截图中，按 2 倍图估计，顶栏约 52 点，工具组约 36 点，右栏约 262 点，格式行约 24 点。网页沿用工作区 58 px 桌面顶栏和可伸缩的 254–285 px 检查器。画布留窄边，纸张默认白色。暗色界面中保留纸面色彩，字数悬在画布底边。
- [Apple 工具栏指南](https://developer.apple.com/design/human-interface-guidelines/toolbars)和 [WWDC25 的 AppKit 演示](https://developer.apple.com/videos/play/wwdc2025/310/?time=1122)提供了分组依据。撤销与重做、新建与插图、缩放、两种检查器各成一组。空间不足时整组收入更多菜单，优先保留检查器。玻璃集中在操作组及浮层，正文和密集格式行采用稳定底色。关于材质扩散、高光及辅助功能边界，参见 [WWDC26 平台概览](https://developer.apple.com/videos/play/wwdc2026/102/?time=1363)。
- 对照 [Mac 版 Pages 的边栏](https://support.apple.com/en-ca/guide/pages/tan0870f78aa/mac)、[字体与字号](https://support.apple.com/en-ae/guide/pages/tane4dc5cd05/mac)及 [iPhone 格式操作](https://support.apple.com/en-by/guide/pages-iphone/tana29e86157/ios)，编辑焦点决定格式目标，检查器也可直接切换标题和正文。桌面常驻右栏，行高至少 26 px。触屏目标为 44 px。900 px 及以下按需从底部展开，滚动纸面使目标文本出现在面板上方，关闭后焦点回到入口。
- 用户第四张截图与 [Mac 版 Pages 模板说明](https://support.apple.com/en-gb/guide/pages/tan5c52a733c/mac)用于确定分类栏、预览、选中描边和创建操作的关系。六个模板用实际文稿数据绘制缩略图。单击或方向键选择，双击、回车或按“创建”应用。Esc 取消。创建可撤销。
- [Pages 缩放操作](https://support.apple.com/en-in/guide/pages/tan484d10397/mac)对应工具栏中的适合宽度和 75%、100%、125%、150%、200%。放大后仅画布滚动。纵向与横向纸张比例定义最小高度，长正文或大字体会撑开纸张。

## 动画与开销

检查器入场 275 ms、退出 205 ms，移动过程中可反向。纸面缩放或停靠变化时，在布局提交前后各读一次位置，按当前可见位置做 260 ms 平移与等比缩放。中途改变方向时从画面当前位置接续。以上时长为网页调校值。

L0 保留页面切换动画。系统或页面减少动态效果时直接切换。后台标签页、缺少动画接口或纸面超过 360 万物理像素时，跳过整页变换。历史最多保留 48 个快照，同一输入组在 720 ms 内合并，插图仅保存资源名。场景离开时取消动画并释放订阅。

## 验证与边界

运行 `pnpm build` 后运行 `pnpm test:browser --case=studio-document chromium webkit firefox --visual`。三引擎覆盖编辑、排版、撤销、模板选择和取消、切换场景保留状态、横向纸张、320 与 390 px 窄屏、减少动态效果。Chromium 另测动画反向、初始文稿区 axe 检查、320 px 触摸模拟及根字号 200% 的横向溢出。

可查看 桌面深色 `artifacts/studio/document-chromium-dark.png`、模板选择 `artifacts/studio/document-chromium-templates.png`、手机检查器 `artifacts/studio/document-chromium-phone-format.png`和 320 px 触屏 `artifacts/studio/document-chromium-touch.png`。这些记录来自浏览器，尚未在十年前的设备上测帧，也未录制原生 Pages 做逐帧比对。

本场景分别编辑标题和正文两个纯文本块，样式应用到整个目标块。字数忽略空白。支持在当前页面内切换场景后继续编辑，刷新页面会重置。暂不处理字符级混排、分页、磁盘保存或 `.pages` 文件读写。
