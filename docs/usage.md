# 安装与使用

[文档](README.md) · [组件目录](implementation.md) · [主题与文案](design/configuration.md) · [表单、面板与内容组件](design/extended.md) · [构建工具](engineering/tools.md)

## 安装

已发布的 v1.0.0 包含 72 组组件。从 [v1.0.0 下载组件包](https://github.com/ViquardProject/ViquardUI/releases/download/v1.0.0/viquard-ui-1.0.0.tgz)，把文件放到应用目录，在该目录执行以下命令。

```sh
pnpm add ./viquard-ui-1.0.0.tgz
```

包名为 `@viquard/ui`，按 MIT 许可使用。发行包通过 GitHub Releases 分发，`private: true` 用于防止误发到 npm。

使用自适应搜索、[标签等新增组件](design/extended.md)或本轮表单修复时，请构建当前源码的 78 组候选版。按[开发步骤](engineering/tools.md)安装依赖，依次执行 `pnpm build`、`pnpm test:consumer`，将生成的 `dist/viquard-ui-1.1.0-rc.1.tgz` 复制到应用目录，在该目录执行以下命令。

```sh
pnpm add ./viquard-ui-1.1.0-rc.1.tgz
```

## 挂载滑块

在支持 CSS 导入的 TypeScript 入口中运行以下示例。`base.css` 提供基础样式，使用完整组件集时改为 `@viquard/ui/style.css`。在页面卸载时调用 `dispose()`，先解绑再删除节点。

```ts
import '@viquard/ui/base.css'
import { bindAdjust, sliderMarkup } from '@viquard/ui/components/adjust'

const host = document.createElement('div')
document.body.append(host)
const session = new AbortController()
host.innerHTML = sliderMarkup({ label: '音量', name: 'volume', value: 25, unit: '%', trackAction: 'thumb' })
bindAdjust(host, session.signal)
host.addEventListener('change', () => {
  const input = host.querySelector<HTMLInputElement>('input[type="range"]')!
  console.log(input.valueAsNumber)
}, { signal: session.signal })

function dispose() {
  session.abort()
  host.remove()
}
```

同一实例只挂一次，重新挂载前调用 `abort()`。同一文档或同一 ShadowRoot 内移动滑块、更改表单归属后，重置会按当前所属表单同步。将组件移到另一个文档、ShadowRoot，或从脱离文档的容器移入页面时，请先卸载，再在新位置挂载。

原生 `input` 表示预览，`change` 表示提交。拖动时可能收到多个预览，取消时恢复原值，无净变化不产生提交。数值均为有限数，默认范围 0 到 100、步长 1。基础样式 `@viquard/ui/base.css` 面向 C01、C03、C04、C08、C09、C19 的轻量接入组合。通用单滑块默认允许点击跳转。只需进度轨道时可设 `compact: true`，保留可访问标签。程序更新进度值后对范围输入派发 `vq-sync` 以同步外观。完整样式入口为 `@viquard/ui/style.css`。主机可以覆盖 `--vq-*` 变量。L0 消费页不加载光学模块。画廊为了可以整份复制，将光学脚本以未执行的数据嵌入 HTML，点击后才解码并初始化，字节已计入整页。

## 变体与联动

[18 项示例](../index.html?example=all)与原控件共享三个公开入口。仅用步进器时可加载基础样式，整套示例用 `@viquard/ui/style.css`。下面的份数控件可从安装包直接挂载。

```ts
import '@viquard/ui/style.css'
import { bindStepper, stepperMarkup } from '@viquard/ui/components/basic'

const host = document.createElement('div')
host.innerHTML = stepperMarkup({ label: '份数', min: 1, max: 20, value: 18 })
document.body.append(host)
const life = new AbortController()
bindStepper(host, life.signal, { repeat: true })
host.addEventListener('change', () => {
  console.log(host.querySelector('input')!.valueAsNumber)
}, { signal: life.signal })

function dispose() {
  life.abort()
  host.remove()
}
```

- `components/nav` 提供 `bindTree`、`bindDetails`、`handoffMenu`、`bindConfirmation` 和 `bindEditSheet`。同一菜单命令要把来源对象传给下层的 `open`，用同一条路径还焦。见[完整装配](../apps/lab/alt-layers.ts)。
- `components/data` 的 `bindSuggestions` 可接 `searchBar` 或独立输入框。`query` 接收词和取消信号，提交只交付当前候选。`bindRetryAction` 将忙碌、失败与取消绑定到同一按钮。见[搜索与按钮](../apps/lab/alt-controls.ts)。
- [传输与恢复](../apps/lab/alt-feedback.ts)组合 `bindFileSelection`、`bindProgress`、`bindNotices` 和 `bindRecovery`。宿主负责请求、进度来源和权限判断。未知总量不传假百分比。
- [长列表与分页](../apps/lab/alt-collections.ts)使用 `bindCollection`、`bindPageWindow`、`bindCollapsible` 和带 `viewport` 的 `bindReorder`。[白板](../apps/lab/alt-collections-board.ts)用 `bindBoardTools`，存储笔迹与撤销由宿主维护。

### 按可用宽度选择搜索形式

[搜索栏示例](../index.html#C15)使用一个真实输入框，缩放、切换模式或关闭都不会重建输入节点。沿用四参数 `searchBar` 可保留原有展开方式。第五个参数支持 `mode`、`openOnFocus` 和 `submit`。调用方提供[示例中的触发器与表单结构](../apps/lab/nav-search.ts)，将按钮的 `aria-controls` 指向该实例唯一的表单 ID。

| mode | 正常宽度 | 用途 |
| --- | --- | --- |
| auto | 宽度达到 28 倍宿主字号时常驻，否则点按展开 | 有伸缩侧栏的工具区 |
| field | 常驻输入 | 文档列表上方 |
| bar | 点击文字入口展开 | 导航栏 |
| icon | 点击放大镜就地展开 | 紧凑工具栏 |
| panel | 点击打开独立浮层 | 宽度固定的操作区 |

设定上述任一模式后，宿主窄于 240 像素或不足 148 像素加 6 倍字号时，改为图标打开独立浮层，保留清除与取消两个入口。开启 `openOnFocus` 后键盘 Tab 聚焦即进入编辑，取消还焦时不会再次展开。绑定返回的控制器可调用 `open()`、`close()`、`expanded()` 和 `setMode(mode)`。清除会更新查询，取消保留查询。启用建议时可用 `bounds` 传入整个搜索表单，避免用过窄的文字输入区定位结果。异步查询仍按请求代次丢弃过期结果。

[标签、步骤条、行内警告和详情列表](design/extended.md)的标记与绑定函数从 `components/data` 导入。

`pnpm test:consumer` 会先把临时包安装到独立目录，从导出映射解析上述入口并核对样式。另见[入口与切换回归](../tests/example-gallery.browser.mjs)和[逐项操作](design/component-variants.md)。

### 在小屏幕上操作

| 场景 | 操作方式 |
| --- | --- |
| [栏目导航](../index.html#C10) 放在窄栏中 | 四个入口需要至少 176 CSS 像素才能并排。更窄时分成两行，直接点选。放宽后可再次横向滑动选择。 |
| [搜索](../index.html#C15) 和 [补全](../index.html#C25) 遇到软键盘 | 键盘挤压视口时，输入框和候选面板会重新定位。可以滚动列表，或用方向键选中候选项后按回车。 |
| [日历](../index.html#C26) 显示不下整个月 | 上下滚动日期区，左右滑动换月。触屏视口窄于 320 CSS 像素时，每周分行显示，日期旁标出星期。点选后用“完成”确认。 |
| [色板](../index.html#C41) 分成多行 | 点按切换到另一行。横拖只在起始行内选择，松手后提交。 |
| [图片预览](../index.html#C59) 旋转到横屏 | 旋转会结束当前捏合并保留缩放比例。松手后可以继续拖动，或使用底部按钮让图片适应窗口。 |
| [标签](../index.html#C75) 被折叠 | 点按“+数量”显示剩余项。键盘展开后可以接着操作新显示的标签，收起时焦点回到展开按钮。 |

## 按需启用光学

[78 组源码索引](design/sources.md) 按组件列出实现、样式和用例。跨组件复用的定位、弹窗预算、行重排、可打断转场与偏好位于 DOM 层。以原生表单值和可见标签为准，投影仅供绘制。标签或图标更新会使投影缓存失效，无法投影时显示原文。

六控件页面可选用 `baseTabs` 保留键盘、拖动和 CSS 指示器。使用 `tabs` 并给每个标签的直接子元素加上 `data-vq-sample` 可启用字形投影。L1 无需加载 WebGL。下例在请求 L2 时执行，`signal` 属于本次增强会话。

```ts
async function enableOptics(signal: AbortSignal) {
  const root = document.documentElement
  const lower = () => { root.dataset.tier = 'L1' }
  try {
    const [{ bindOptics }, { createRenderer }] = await Promise.all([
      import('@viquard/ui/dom/optics'), import('@viquard/ui/glass')
    ])
    if (signal.aborted) return
    root.dataset.tier = 'L2'
    return bindOptics(createRenderer, signal, lower)
  } catch {
    if (!signal.aborted) lower()
    return undefined
  }
}
```

同一文档由宿主统一管理会话。档位降低或取消会话时回收画布，重新启用时创建新会话。读取和订阅使用两组独立的系统查询，避免同步读取吞掉变更通知。系统减少动态、降低透明度、高对比或页面隐藏时不会新建光学上下文。按需从 `@viquard/ui/dom/pressure` 引入 `monitor(signal, drop)` 估计连续活动帧的间隔，`drop(true)` 表示要求切至 L0。窗口刷新节奏只作为降档信号，实际呈现仍以设备追踪为准。弹窗在定位时按当前可见弹窗余量选择整面、边缘或静态材质。字稿、滚动投影、高光各有独立的局部面积上限。

## 复用控件与材质

画廊、组合演示和逐帧对照页使用同一套组件。原生输入保留值、表单提交、键盘和辅助技术语义。可见的选择框用 `bindSelectField`，色样用 `swatchMarkup`，步进器用 `stepperMarkup`，进度与音量用 `sliderMarkup` 和 `bindAdjust`。宿主修改滑块范围或值后，可在对应 input 上派发 `new Event('vq-sync')` 同步显示，不触发用户提交。性能基线 `dist/native.html` 专用于测量原生输入的开销。

用 [玫瑰色强调色](../index.html?theme=dark&accent=rose) 预览，另有 blue、green、orange、violet 和 system。按控件或父容器设置 `--vq-accent`、`--vq-switch-on`、`--vq-dock-ink` 与弱选中底色 `--vq-wash`。滑块可单独指定 `--vq-slider-ink`，缺省跟随强调色。深浅色都应核对前景 `--vq-on-accent`。拖动时检查轨道、折射层和松手后的颜色，开关还要覆盖开、关和取消。

桌面侧栏用 `railMotion` 处理布局变化，只对可见项做短暂位移。目录用 `folderMotion` 处理开合和反向。抽屉收起时内容与外框有不同位移，完成后恢复焦点。菜单、搜索和播放器在收起时继续响应键盘。面板的玻璃中心优先遮蔽底层文字，边缘仅投影允许取样的内容。滚动停止后不持续采样。检查脚本见 `tests/glass-polish.browser.mjs`、`tests/scroll-glass.browser.mjs`、`tests/color-adjust.browser.mjs` 和 `tests/studio-reuse.browser.mjs`。

## 悬浮控件与静止折射

在 [C16](../index.html?theme=dark#C16) 内滚动曲目，停在字迹或分隔线经过玻璃边缘的位置，再点一下曲名展开或收起进度。点击曲目切歌并播放，暂停时点「下一首」只换曲目。进度和音量沿用同一个滑块，媒体进度条的静止外观缩小到 4 px 轨道和约 13 px 圆点，保留原有 44 px 操作高度。

- C10、C11、C16、C18、C32 通过 `scrollBar` 绑定滚动区域与悬浮控件。只有明确添加 `data-vq-reflect` 的短列表和表格可以投影。表格的外层容器为定位参照。每条投影在 L1 最多 48,000 像素，L2 最多 96,000 像素，内容离开玻璃后不占用空画布。C10 和 C16 展开或折叠时，折射条直接使用外壳的 Web Animations 进度，嵌套控件按相同关键帧抵消缩放。同一投影条复用已测量的行和同色扩散光，落稳后沿用最后一帧的字稿。字形与扩散光共用 72,000 像素的缓存上限，超出时直接绘制剩余行。视口离开、内容失效或隐私标记变化时释放缓存。控件和列表都静止时不轮询。
- 画廊顶栏只覆盖搜索与按钮组。点按、鼠标悬停和键盘聚焦与背景独立。停稳时保留最后的有效投影，关闭面板、切换到基础档、撤掉授权或启用辅助显示时回收。内容更新和滚动区域改变时按需重绘。图片工具栏另见[局部封面映射](gallery/variants.md)。
- `tests/scroll-refraction.browser.mjs` 与 `tests/scroll-glass.browser.mjs` 会在动画结束后检查像素稳定、没有重复绘制，并测试滚轮、触摸、内容变更、离屏恢复和隐私标记。`tests/feedback.browser.mjs` 检查按压和释放后的底色、高光和焦点。

## 独立玻璃与分组

完整样式入口为 `@viquard/ui/style.css`。在容器上调用一次 `bindSpecular(root, signal)`。顶栏可以直接使用 `@viquard/ui/components/nav` 的 `navIconMarkup({ icon: 'back', label: '返回' })`，它输出一个具有可访问名称和 44 CSS 像素命中区的原生按钮。图标、按压和回弹由组件提供。调用方绑定返回或菜单等业务动作。

筛选标签由 `bindChips` 注册。移动时只提升被拉动的标签，接触越过同级标签时保留各自边缘。相邻标签原位绘制，只透出下方颜色和轮廓。内嵌按钮可用 `data-vq-elastic="inline"`，选择行用 `data-vq-elastic="row"`，下拉按钮用 `data-vq-elastic="field"`。只在明确拉动后显示临时受力表面，表单编辑区和已有拖动控制器不使用这些标记。多列菜单每列独立捕获和回弹。参见[组件分组与验收](research/elastic-pull.md)。

## 对话工具与分合实验

[C37 对话工具](../index.html?theme=dark#C37) 的 `data-split` 表示初始分开。向另一枚图标拉动时保留各自轮廓，松手后回到预设间距。点按波形或选择「融合」可演示组合。组合后向外拉可以观察分离和回弹，滑块可停在任意中间位置。Escape 恢复原目标。

`glassUnion(pair, signal, options?)` 返回的控制器接收布尔值，`true` 为分离。`scrub(0…1)` 可停在连续进度，`progress()` 返回当前显示值。`--vq-union-size`、`--vq-union-width` 和 `--vq-union-gap` 分别控制直径、合并宽度和分离间距。起始侧的 `button[data-primary]` 可拖动，末端的 `button[aria-haspopup=menu]` 保持原位。装饰层不拦截点击。

可选项 `bounds` 指定拖动区域，默认使用父元素。`onPull(progress, phase)` 同步外部控件，拉动时 `preview` 给出临时值，松手时 `commit` 或取消时 `cancel` 给出原目标。显式设置通过布尔控制器或 `scrub` 完成。`background` 接收一张可读的、未变换的 `object-fit:cover` 图片，位置使用百分比，图片与工具组的相对位置在拖动期间应保持稳定。没有可用图片时保留 CSS 材质和分合。调用方卸载时中止传入的信号。详见[示例接入](../apps/lab/pair.ts)和[几何与取样说明](research/liquid-drag.md)。

基础按钮、标签、步进器、选择器、颜色按钮和工具栏通过 `bindSpecular` 的根监听响应轻拉。超过阈值才捕获指针，松手不会触发原来的点击。短菜单可四向拉动，长菜单优先保留纵向滚动。参见[受力与回弹](research/elastic-pull.md)。可平移的文字测试镜片用 `dragStrain` 将速度转换为按方向伸缩的 `--vq-strain` 和偏转高光的 `--vq-tilt`。停止移动后形变衰减，按住时仍保留抬升。

`unionMenu(pair, panel, signal, action)` 把末端的 `aria-haspopup="menu"` 按钮连接到浮层里的单个命令列表。通过 `data-value` 回传命令，画廊单独处理临时对话。波形按钮用于演示分合。可用方向键、Home、End、Escape、触控或鼠标操作。手机融合态由整块胶囊收向点击处，外沿先铺开，文字后显。已分离时仅末端参与形变。收回时先隐去命令，再把轮廓交还原位。参照 [WWDC26 的更多操作](https://developer.apple.com/videos/play/wwdc2026/269/?time=416) 和 [SwiftUI 玻璃过渡演示](https://developer.apple.com/videos/play/wwdc2025/323/?time=451)。

精确指针且宽度至少 701 CSS 像素时保留工具栏。参照 [AppKit 工具分组演示](https://developer.apple.com/videos/play/wwdc2025/310/?time=1191)，并用 macOS 27.2 上的 `NSToolbar` 和 `NSMenuToolbarItem` 样例核对。示例在合并时宽 73、高 36 点，分离时两圆相隔 8 点。带图标的菜单宽 203、高 248 点，行高 24 点。空间足够时菜单起始边向外偏 5 点，顶边和按钮底部交叠 2 点。网页按可视区域调整方向和高度，保留滚动。以上是这组样例的实测值。网页曲线由公开演示和触控反馈调校，原生窗口缓存不能测量系统合成的折射与淡出曲线。

## 三档渲染

- **基础 L0** 保留原生表单、轻量变换和装饰层裁剪。按下按钮、切换标签页、打开菜单、翻页和展开条目都有[轻量反馈](design/motion.md)，减少动态效果时直接切换。按钮和输入框使用 `--vq-rest` 与 `--vq-contour` 确定静态底色和轮廓。底栏选中底与增强模式共用位置、宽度和填充图标，滚动或切换档位时保留命中位置。无实时模糊、WebGL 或 SVG 位移，停用分段字稿。[实际像素回归](../tests/base-rendering.browser.mjs)检查深浅主题、切换位置、控件可辨性和画布释放。辅助偏好覆盖材质和动效。
- **动效 L1** 使用可打断的弹簧。开关和滑块局部重建轨道。开关在抬升过程中分批构建弧面采样表，跨实例复用一份密度对应的表。单个活动把手的 2D 画布最多 174 × 114 像素，几何、轨道颜色和焦度均稳定时停止写入。该路径只使用自身颜色和轨道位置，无 2D 上下文或颜色格式无法解析时回退到 CSS 投影。分段按下后使用上限 72,000 像素的单行透明字稿，分色层复用同一组字形。中间直接保留原字稿，两端各最多采样 24 个窄条，只在端帽经过笔画时做局部拉伸和色散。超出限制、含子节点、换行或宽度不匹配的字稿退回原字。底栏只采样显式提供的文字和单路径图标。首次抬升时向局部 CPU 画布写一份字稿，仅读取这份字稿的透明度。中央直接插值，距弧边最多 12 CSS px 内沿曲面法线分别投影颜色通道。上下半区复用几何量，跳过没有笔画的部分。显示画布限为 331 × 177 像素，图文及材质合并成每帧一次像素写入。空间、字号或图标不适合采样时保留 CSS 图文层。滚动条边缘按实际滚动位置更新装饰。
- **文字折射测试** 首次开启时复用画廊海面照片并合成 SVG 背景和标题。平色与网格背景可用于独立校准。L1 使用两张局部 SVG 位移图。折射随抬升加深，窄边沿反射方向从同一背景的缩小副本取色。移出测试区时，仅将相交的画廊片段投影到不可交互的影子树中。排除可编辑区、口令、文件名、输入值和媒体。页面镜片是受限演示，不能保证任意布局、嵌套滚动或动态内容完全对齐。
- **光学 L2** 选择增强光学或打开 [Liquid Glass 演示](../index.html?specimen=glass) 后创建一个 WebGL2 上下文。标题按实际字形和基线绘入 1536 × 800 的 sRGB 纹理，与背景一起采样。每次修订分 20 条上传，每帧最多一条 40 行、240 KiB 的图像。完整前显示 L1 预览。六级纹理用于按入射角或材质调整清晰度。圆镜从同一曲面计算透射、反射和菲涅耳权重，拖动形变会同时校正底图坐标与法线。见[模型和实验](research/liquid-glass.md)。C03–C05 交互时接管同一个小画布，按当前轨道几何、抬升、速度与光照渲染。色散集中在斜面上。分段和页面镜片沿用局部路径。
- **资源与失效** 拖动不捕获全页。空闲和稳定按住时停止调度，取消或偏好改变会回收临时字稿。面积、缩放和字节上限来自[预算源](../spec/budgets.json)。默认勾选「保持玻璃档位」。L1 和 L2 都不启动降档计时，慢帧不会减少后续镜片的采样密度、导航弧边柔焦或局部折射。固定像素和内存上限始终生效。取消勾选后从 60 Hz 起估计连续活动间隔，稳定的更快节奏才会收紧目标。拖动与滚动观察连续帧，独立回弹同时检查前一帧的脚本开销，单次滚动后用于收尾的空回调不计入连续输入。持续超载允许降档，严重停顿可直接回到 L0。WebGL2 启动失败或上下文丢失时仍回退至 L1，辅助显示优先使用 L0。

**保留的限制**包括三件及以上物体连续融合、视频光学、任意网页像素采样，以及 Apple 系统反射的精确还原。其余组件主要依靠表面光照、变形和层次过渡。脚本按需共享帧时钟。独立构建的可选脚本有自己的时钟。跨所有绘制路径的统一读写阶段、全页合计 GPU 成本、分阶段恢复与设备准入仍需验证。浏览器需支持现代 DOM、Pointer Events、AbortController、原生对话框等。目标是让旧硬件运行可维护的浏览器。未验证十年前发布的浏览器版本。

使用 `?theme=dark#C04` 或 `?theme=light#C11` 可直接检查指定主题。侧栏底部显示最终生效档位，窄屏在目录抽屉内查看。原生深色与音量录屏的范围、参数和复查步骤见[转场与边界处理](design/transitions.md)。
