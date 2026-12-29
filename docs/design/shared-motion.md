# 深色玻璃和组件之间的过渡

[文档](../README.md)

在[深色画廊](../../index.html?theme=dark&glass=1)中试一下这几组动作。先打开显示设置，展开到一半再按原按钮。接着点侧栏切换分类，在搜索框输入 slider 再清空。最后进入[音乐资料库](../../index.html?theme=dark#music)，切换专辑和列表。

## 光从哪里来

旧版深色侧栏的蓝色斜弧和卡片上的亮带直接画在底图里。折射引擎会把它们带进悬浮面板。旧的指针照明还会在滑块、分段选择和其他手势表面上叠加一层白光。

深色模式现在使用低明度的底图。按下时保留轮廓响应、背景位移和来自周围图像的反射，关掉独立白色光源与指针聚光。自选照片、插画原有的亮区和测试标尺保留。投影平面按面板静止时的像素尺寸与圆角取样。形变中的椭圆半径只影响外轮廓，避免把按钮的圆角扩大成横贯面板的弧线。

## 哪些元素一起移动

| 操作 | 保留的关系 |
|---|---|
| [手机级联菜单](../../index.html?glass=1#C19) | 从操作按钮收紧并展开。子级沿当前菜单轮廓换页，返回时保留上一级位置。桌面级联列沿展开方向显现，悬停仍用稳定的目标矩形。 |
| 设置、编辑弹窗、抽屉、分享、命令面板和[侧边检查器](../../index.html?glass=1#C61) | 从实际触发位置出发，关闭前重新测量入口。反向时从当前进度沿原轨迹折返，焦点与选中值立即更新。 |
| [图片预览](../../index.html?glass=1#C59) | 预览视口和缩略图单独配对，照片相对外壳移动，标题与工具条在空间足够时出现。 |
| 分类、搜索、树、排序和转移列表 | 对保留下来的节点测量变化前后的矩形。跨页时把只露出一小段的远处卡片排除出长距离匹配，交给附近的空位，避免整行穿过下一行。 |
| 音乐资料库、[文稿](../../index.html?theme=dark#document)、[项目](../../index.html?theme=dark#project)与[样式](../../index.html?theme=dark#variants) | 封面按作品匹配。文稿侧栏、项目树与预览面板从工具按钮展开。文件切换与页签从当前选择位置显现。 |
| 滑块、分段选择和开关 | 拖动中使用指针位置。只有切换、重排和松手后的回落使用时间曲线。日历和调色区使用组件自身的动效。文件选择窗口由系统管理。 |

## 轨迹与中断

共用逻辑位于 [morph.ts](../../packages/dom/morph.ts)。[原始测量](../research/glass-curves.md)给出了菜单外扩和胶囊中心回位的依据。这里把两条曲线用于不同的量。

- 宽度外扩使用三次贝塞尔控制点 (0.305, 0.93) 与 (0.716, 1)。高度在最初一段稍晚跟进。高度变化造成的中心移动与高度共用进度，使侧栏贴近屏幕边缘。
- 剩余中心位移使用 (0.264, 0) 与 (0.337, 1)。每段按约 8 毫秒的间距采样，四角分别计算，对横纵缩放作补偿。文字等比缩放，空间不足时暂缓显现。
- 面板的基本展开时间为 268 毫秒，收回为 208 毫秒。粗指针增加 46 毫秒。实际位移与尺寸变化最多再增加 112 毫秒。反向只播放剩余部分。短提示单独使用更短的时间窗。
- 启用减少动态效果时，活动过渡直接完成，关闭流程仍负责释放模态状态并恢复焦点。L2 的锁定设置不会覆盖无障碍偏好或 WebGL 不可用的情况。

## 接入自定义面板

在按钮仍可测量时登记来源。显示对话框并完成布局后启动过渡。每个面板只绑定一次退出事件。示例使用打开按钮 `#open`、对话框 `#panel` 和内部关闭按钮 `#close`。卸载时调用 `life.abort()`。

```ts
import { anchorMorph } from '@viquard/ui/dom/morph'
import { dismissModal, modalExit, travel } from '@viquard/ui/dom/presence'

const button = document.querySelector<HTMLButtonElement>('#open')!
const panel = document.querySelector<HTMLDialogElement>('#panel')!
const closeButton = panel.querySelector<HTMLButtonElement>('#close')!
const life = new AbortController()
const { signal } = life

modalExit(panel, signal)
button.addEventListener('click', () => {
  if (panel.open) return
  anchorMorph(panel, button)
  panel.showModal()
  travel(panel, 'panel', true)
}, { signal })
closeButton.addEventListener('click', () => dismissModal(panel), { signal })
```

列表可用同一模块导出的 flipGroup 进行同步重排。保留原有元素有助于维持选择、焦点和输入状态。没有有效入口时，travel 使用基础过渡。预览图可通过 anchorMorph 的第三个参数传入来源与目标节点。

## 复查

[画廊和场景](../../tests/magic-move.browser.mjs)、[导航与数据](../../tests/navigation-morph.browser.mjs)、[表单与浮层](../../tests/extra-morph.browser.mjs)、[暗色采样](../../tests/night-glass.browser.mjs)与 [L2 长帧](../../tests/optical-priority.browser.mjs)各自覆盖不同路径。几何测试暂停浏览器动画，在指定时间采样后反向，比较接缝两侧的位置与尺寸。时间线采样不能证明实际设备的帧率。这些时长和曲线属于 Web 实现，Apple 没有发布对应的内部动画参数。
