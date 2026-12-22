# 尺寸与样式

在画廊打开「应用场景 → 尺寸与样式」，或直接访问 [#variants](../../index.html#variants)。初始并列三组封面编辑工具，依次修改标题、滤镜、位置、字号、缩放和标题可见性，再打开预览。每组独立保留设置。同一张封面的收藏状态在三组之间共享。切换封面时标题回到对应名称，保留本组排版与滤镜。切换场景可继续编辑，刷新后复位。

## 检查封面工具栏

在「蓝调时刻」观察紫色轮廓光穿过左侧按钮下方的弧边。试着缩放、更换封面、改为黑白，再切换小、中、大尺寸。整组操作使用同一层玻璃。手指松开后折射仍在，按钮的接触光单独退去。切到实色或轻量样式后关闭投影。

仅从当前示例已登记的本地封面裁剪。按实际显示比例、位置和缩放求出取样范围，沿胶囊边缘法线偏移，中心维持图案位置。L1 每组最多 9,000 个输出像素，L2 最多 20,000 个。普通页面滚动不会改变工具栏和封面的相对位置。只有相对位置、内容、材质或几何变化才需要更新。降到 L0、降低透明度、增强对比度或减少动态效果时撤掉采样。验证见 `tests/studio-var-glass.browser.mjs`。

## 对照与取舍

| 原生参考 | 在网页中检查的行为 |
| --- | --- |
| [Apple Music 收藏](https://support.apple.com/en-gb/guide/music/musf33a29ebf/1.7/mac/27) 与 [上下文菜单](https://developer.apple.com/design/human-interface-guidelines/context-menus) | 收藏可直接点，也可从菜单操作。对封面右键、长按、聚焦工具栏后按 Shift+F10，或点更多，都指向当前封面。标题输入框保留浏览器文本菜单。 |
| [照片的滤镜](https://support.apple.com/en-euro/guide/photos/phte0af949f0/12.0/mac/27) 与 [分段控件](https://developer.apple.com/design/human-interface-guidelines/segmented-controls) | 等宽三段互斥，调整后直接更新封面和预览。旁边的缩放按百分比显示，点轨道、拖动和方向键都能改变画面。 |
| [Pages 字号](https://support.apple.com/en-ae/guide/pages/tane4dc5cd05/mac)、[步进器](https://developer.apple.com/design/human-interface-guidelines/steppers) 与 [文本输入](https://developer.apple.com/design/human-interface-guidelines/text-fields) | 数字、加减和键入处于同一组。标题直接编辑并按文字方向显示，长标题在小图省略、预览折行。标题收起时保留编辑面板的位置。 |
| 用户提供的 Xcode、Pages 工具栏截图与 [工具栏](https://developer.apple.com/design/human-interface-guidelines/toolbars) | 一组操作共用一层外沿，按下和选中只改变组内局部状态。窗口变窄时把整组尺寸与重置命令收到更多菜单，保留可访问名称。 |
| [WWDC25 AppKit 尺寸与形状](https://developer.apple.com/videos/play/wwdc2025/310/?time=931)、[按钮](https://developer.apple.com/design/human-interface-guidelines/buttons) 与 [排印](https://developer.apple.com/design/human-interface-guidelines/typography) | 小号圆角矩形适合紧凑布局，大号按钮使用胶囊。字段、菜单用更小的圆角保持文字边线整齐。预览采用强调色，还原靠中性底区分。 |

## 尺寸和材质

以下数值是这个网页的设计选择，基于默认 16 px 根字号。Apple 的 pt、Web 的 CSS px 和显示屏物理像素不能直接等同。原生参考支持设计方向，本页未测量原生逐帧动画或调用 AppKit。

| 容器 | 桌面按钮最小高度 | 控件字号 | 图标 | 字段圆角 |
| --- | ---: | ---: | ---: | ---: |
| `.vq-variant[data-size=small]` | 28 px | 12.5 px | 15 px | 7 px |
| `.vq-variant[data-size=regular]` | 36 px | 14 px | 18 px | 10 px |
| `.vq-variant[data-size=large]` | 46 px | 16 px | 21 px | 13 px |

- 顶部可在三组对比与单组预览间切换。展示区宽度达到 47 rem 且支持 subgrid 时对齐各行。窄屏或旧浏览器纵向呈现，同样的控件保留自身名称和顺序。
- 触屏或宽度不超过 620 px 时扩大交互区域。小号按钮和分段的可见底板收进 44 px 触控区，输入字号至少 16 px。可编辑字段会随字体增高。滑块复用 C04 的拖动几何，三档改变可用轨道宽度和旁边的数字字号，保留拖动手柄的尺寸。
- `data-style=glass` 让悬浮工具栏采样封面，高光集中在边缘。实色 `inset` 使用不透底的工具栏底色。轻量 `plain` 简化按钮与字段边框，在照片上保留衬底保证可读。强调色、按钮内容和停用状态对三个示例一起生效。仅图标时仍保留完整动作名。
- 「还原」只重置当前组，工具栏的「重置全部样式」还会清空收藏并重置三组。顶部配置区在停用示例时保持可用。

## 动效和性能

- 工具栏折射使用相框中心到工具栏左上角的相对距离。缩放时直接用当前倍率计算取样范围，避免在每次写入图片变换后读取布局。换图滑动期间重新测量相对位置。改变尺寸、材质、可见性或采样授权也会刷新或回收缓存。

- 尺寸切换只对布局完成后的内容做短距离入场。文字与图标切换复用布局过渡。工具按钮、菜单、对话框和滑块共享组件库的按压、退出和减弱动态规则。标题字号通过正常排版更新，控件尺寸不靠缩放截图模拟。
- 有效区域只计算当前显示的封面工具组，按每块宽高各加 30 px 再乘设备像素比的平方来预估总面积。总计超过 48,000 物理像素时跳过这组 5 px 背景虚化。上限只用于局部采样决策，不代表 GPU 实际开销或帧率承诺。
- 基础模式、降低透明度、增强对比度或减弱动态时不启用这组背景虚化。光学模式按运行时能力使用共享折射滤镜。只在挂载、窗口或工具组尺寸变化时重新检查预算，离开场景移除监听器和观察器。

## 复查

运行 `pnpm build` 和 `pnpm test:browser --case=studio-variants chromium webkit firefox --visual`。测试先操作真实控件，再检查状态、重置、窄屏和放大文字。按浏览器生成 `artifacts/studio/variants-<引擎>-<场景>.png`。这些是网页渲染证据，移动宽度检查不能替代真机手势和旧机性能测量。
