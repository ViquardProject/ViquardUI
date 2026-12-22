# 开发预览、接入和验证

[手册](../README.md) · [离线画廊](../index.html) · [验收依据](verification.md) · [里程碑](delivery.md)

## 查看效果

在浏览器打开根目录的 `index.html`。它是可复制的单文件，内含 37 组中文示例、SVG 图标和四种背景。无需联网、登录、CDN 或构建工具。页面内的搜索、上传、音频和编辑演示使用本地合成内容。手机可用能执行 JavaScript 的浏览器打开，系统文件预览器可能只显示静态内容。

1. 默认显示全部组件。按 `/` 搜索 `C04`、`Slider` 或“滑块”。切换分类保留未重置的输入，单卡圆箭头重新挂载当前示例。桌面侧栏或手机左上角菜单切换画质。按 Tab 移动焦点，Esc 退出浮层。
2. 点一下音量轨道的空白部分，数值应保持不变。轻点把手看抬升与回落。按住把手不动，确认蓝色圆端出现。慢拖、急停，再松手。按住开关拖到另一端，确认松手后才更改底轨颜色。双端范围允许重合。按住“周”慢慢拖向“月”，观察弧面经过笔画的瞬间，停在“月”后观察中心的字。再短点“周”，观察手指离开后的切换。见[原生对照与时机](research/interaction-evidence.md)。
3. 打开右上角“显示设置”，勾选“文字折射测试”。点“更改文字”，输入短标题。按住测试镜片，观察靠近边缘的笔画如何变形。松手回到拉动前的位置。打开“自由移动”，把镜片拖出测试区，移到卡片标题上，松开后滚动页面。点镜片旁的收回按钮、双击或按 Esc 收回。方向键微调 8 CSS px，Shift 加方向键移动 32，回车居中。点“增强光学”，再按三次“切换背景”。用同一格线比较静置、按住与释放。无 WebGL2 时回到 L1 并提示重试。
4. 在“级联菜单”用右键或“操作”打开，进入“移动到”的子菜单再展开“归档”，按 Esc 逐层后退。栏目导航、顶栏、播放器和滚动边缘在卡片内部滚动。手机将栏目放在下方，向下浏览收起为当前图标。宽屏将栏目和播放控制放到上方。城市选择器只在窄屏粗指针上采用底部面板。详见[平台与材质规则](design/ios27.md)。右上角切换主题、调整玻璃浓度及辅助偏好。系统强制的减少运动、降低透明度和增强对比度优先。启用任一辅助偏好会关闭光学。画廊刷新后默认请求 L1，基础宿主默认走 L0。

## 悬浮控件与静止折射

在 [C16](../index.html?theme=dark#C16) 内滚动曲目，停在字迹或分隔线经过玻璃边缘的位置，再点一下曲名展开或收起进度。点击曲目切歌并播放，暂停时点「下一首」只换曲目。进度和音量沿用同一个滑块，媒体进度条的静止外观缩小到 4 px 轨道和约 13 px 圆点，保留原有 44 px 操作高度。

- C10、C11、C16、C18、C32 通过 `scrollBar` 绑定滚动区域与悬浮控件。只有明确添加 `data-vq-reflect` 的短列表和表格可以投影。表格的外层容器为定位参照。每条投影在 L1 最多 48,000 像素，L2 最多 96,000 像素，内容离开玻璃后不占用空画布。
- 画廊顶栏只覆盖搜索与按钮组。点按、鼠标悬停和键盘聚焦与背景独立。停稳时保留最后的有效投影，关闭面板、切换到基础档、撤掉授权或启用辅助显示时回收。内容更新和滚动区域改变时按需重绘。图片工具栏另见[局部封面映射](design/studio-variants.md)。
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

## 复用控件与材质

画廊、组合演示和逐帧对照页使用同一套组件。原生输入保留值、表单提交、键盘和辅助技术语义。可见的选择框用 `bindSelectField`，色样用 `swatchMarkup`，步进器用 `stepperMarkup`，进度与音量用 `sliderMarkup` 和 `bindAdjust`。宿主修改滑块范围或值后，可在对应 input 上派发 `new Event('vq-sync')` 同步显示，不触发用户提交。性能基线 `dist/native.html` 专用于测量原生输入的开销。

用 `?theme=dark&accent=rose` 预览，另有 blue、green、orange、violet 和 system。按控件或父容器设置 `--vq-accent`、`--vq-switch-on`、`--vq-dock-ink` 与弱选中底色 `--vq-wash`。滑块可单独指定 `--vq-slider-ink`，缺省跟随强调色。深浅色都应核对前景 `--vq-on-accent`。拖动时检查轨道、折射层和松手后的颜色，开关还要覆盖开、关和取消。

桌面侧栏用 `railMotion` 处理布局变化，只对可见项做短暂位移。目录用 `folderMotion` 处理开合和反向。抽屉收起时内容与外框有不同位移，完成后恢复焦点。菜单、搜索和播放器在收起时继续响应键盘。面板的玻璃中心优先遮蔽底层文字，边缘仅投影允许取样的内容。滚动停止后不持续采样。检查脚本见 `tests/glass-polish.browser.mjs`、`tests/scroll-glass.browser.mjs`、`tests/color-adjust.browser.mjs` 和 `tests/studio-reuse.browser.mjs`。

## 实现范围

工作包归属以[交付清单](delivery.md)为准。现有装配能否用于下一轮任务，参见[能力清单](design/capabilities.md)和[原生字段独立接入示例](engineering/component-playbook.md)。下表的源码路径用于定位实现，对外可用的模块见[导出表](../tools/package.mjs)。

| 操作和验收映射 | 可复用入口与演示装配 | 主要反例和验证位置 |
| --- | --- | --- |
| 基础控件 C01 属 WP01，C02、C06、C07 属 WP06 | `components/basic` 的按钮、筛选片、步进器和复选组，`apps/lab/basic.ts` | 忙时双击、删除后还焦、数值越界、半选和方向键，`tests/basic.browser.mjs` |
| C03–C05、C08 · WP02、WP05，C03、C04、C08 另见 WP01 | `components/adjust` 的标记生成器与 `bindAdjust`，`core/adjust-motion` 解析弹簧 | 反向、终点、取消、数字输入、RTL、拖后按键。`tests/adjust.test.mjs`、`tests/adjust.browser.mjs`、`tests/interrupt.browser.mjs` |
| C09–C11、C13–C18 · WP03 | `components/nav` 的标签、搜索、滚动和抽屉绑定，`apps/lab/nav*.ts` 的片段路由和播放器 | 组字被截断、滚动反复收缩、返回失焦，`tests/nav.test.mjs`、`tests/nav.browser.mjs` |
| 工具栏 C12 · WP04、WP05 | `components/nav` 的 `toolbar` 处理优先级与溢出。[工具栏](../packages/components/nav/nav-tools.ts)与[分组示例](../apps/lab/studio-parts.ts) | [窄屏更多菜单](../tests/studio-music.browser.mjs)验证命令结果。还需显式断言命令只触发一次，焦点不留在隐藏组 |
| C19–C23 · WP04，C19 另见 WP01 | `components/nav` 的锚点、菜单、提示、对话框和面板，`apps/lab/nav-layers.ts` | 展开时中断、旧滚动事件关闭新菜单、键盘逃生，`tests/nav.browser.mjs`、`tests/interrupt.browser.mjs` |
| C24–C30 属 WP06，C31–C36 属 WP07 | `components/data`、`core/data`，`apps/lab/data*.ts` 的输入、选择、反馈、表格和编辑浮条 | 过期进度、翻页、重排、文件边界和编辑命令。`tests/data.test.mjs`、`tests/data.browser.mjs` |
| 对话工具 C37 · WP04 | `core/fusion`、`components/nav` 的 `glassUnion`、`unionMenu`，`apps/lab/pair.ts` | 二维拖动、折射、方向切换、中断、焦点及八项命令。见 `tests/fusion.browser.mjs`、`tests/mobile.browser.mjs`、`tests/union.browser.mjs` 和 `tests/union-actions.browser.mjs` |
| 材质与调度 · WP02、WP04、WP05、WP08 | `core/quality`、`glass`、`apps/lab/optical.ts` | 黑白标尺、复用单个画布、上下文丢失、主动降档。`tests/quality.test.mjs`、`tests/optics.browser.mjs` |
| 交付与验证 · WP00、WP09–WP11 | `tools/build.mjs`、`tools/consumer.mjs`、`tools/verify.mjs` | 依赖反例、独立离线安装、无 GPU 操作、窄屏字号与无障碍，`tests/contracts.test.mjs`、`tests/mobile.browser.mjs`、`tests/accessibility.browser.mjs`、`tools/performance.mjs` |

**完成度按上表的操作理解。** 37 组都有可操作的页面实例。包内复用的是标记生成器、样式、行为和核心规则。部分组合的业务数据和状态仍属于实验场，例如分组路由、8 秒合成音频、文件上传和重试模拟、编辑器示例段落。示例不发送文件，不接真实服务，也不对外部编辑器正文取样。没有对兄弟项目执行迁移。

## 三档渲染

- **基础 L0** 保留原生表单、轻量变换和装饰层裁剪。按钮和输入框使用 `--vq-rest` 与 `--vq-contour` 确定静态底色和轮廓。底栏选中底与增强模式共用位置、宽度和填充图标，滚动或切换档位时保留命中位置。无实时模糊、WebGL 或 SVG 位移，停用分段字稿。[实际像素回归](../tests/base-rendering.browser.mjs)检查深浅主题、切换位置、控件可辨性和画布释放。辅助偏好覆盖材质和动效。
- **动效 L1** 使用可打断的弹簧。开关和滑块局部重建轨道。开关在抬升过程中分批构建弧面采样表，跨实例复用一份密度对应的表。单个活动把手的 2D 画布最多 174 × 114 像素，几何、轨道颜色和焦度均稳定时停止写入。该路径只使用自身颜色和轨道位置，无 2D 上下文或颜色格式无法解析时回退到 CSS 投影。分段按下后使用上限 72,000 像素的单行透明字稿，分色层复用同一组字形。中间直接保留原字稿，两端各最多采样 24 个窄条，只在端帽经过笔画时做局部拉伸和色散。超出限制、含子节点、换行或宽度不匹配的字稿退回原字。底栏只采样显式提供的文字和单路径图标。首次抬升时向局部 CPU 画布写一份字稿，仅读取这份字稿的透明度。中央直接插值，距弧边最多 12 CSS px 内沿曲面法线分别投影颜色通道。上下半区复用几何量，跳过没有笔画的部分。显示画布限为 331 × 177 像素，图文及材质合并成每帧一次像素写入。空间、字号或图标不适合采样时保留 CSS 图文层。滚动条边缘按实际滚动位置更新装饰。
- **文字折射测试** 首次开启时复用画廊海面照片并合成 SVG 背景和标题。平色与网格背景可用于独立校准。L1 在镜片内做局部 SVG 位移。只有按住测试镜片时才在边缘叠加压缩反像。移出测试区时，仅将相交的画廊片段投影到不可交互的影子树中。排除可编辑区、口令、文件名、输入值和媒体。页面镜片是受限演示，不能保证任意布局、嵌套滚动或动态内容完全对齐。
- **光学 L2** 手动开启后创建一个 WebGL2 上下文。顶部标题按实际文字和布局绘入 1024 × 256 纹理，与背景一起采样。修订按四条上传，每帧至多 256 KiB，完整前显示 L1 预览。C03–C05 交互时接管同一个小画布，按当前轨道几何、抬升、速度与光照渲染。色散集中在斜面上。分段和页面镜片沿用局部路径。
- **资源与失效** 拖动不捕获全页。空闲和稳定按住时停止调度，取消或偏好改变会回收临时字稿。面积、缩放和字节上限来自[预算源](../spec/budgets.json)。开发预览从 60 Hz 起估计连续活动间隔，稳定的更快节奏才会收紧目标。拖动与滚动观察连续帧，独立回弹同时检查前一帧的脚本开销，单次滚动后用于收尾的空回调不计入连续输入。首次慢帧窗口先减少底栏、标签与开关的色散计算，持续超载再降档。严重停顿直接回到 L0，无自动升档。降档保留指针位置，不改写用户值。

**保留的限制**包括多物体连续融合、视频光学、任意网页像素采样，以及 Apple 系统反射的精确还原。其余组件主要依靠表面光照、变形和层次过渡。脚本按需共享帧时钟。独立构建的可选脚本有自己的时钟。跨所有绘制路径的统一读写阶段、全页合计 GPU 成本、分阶段恢复与设备准入仍需验证。浏览器需支持现代 DOM、Pointer Events、AbortController、原生对话框等。目标是让旧硬件运行可维护的浏览器。未验证十年前发布的浏览器版本。

使用 `?theme=dark#C04` 或 `?theme=light#C11` 可直接检查指定主题。侧栏底部显示最终生效档位，窄屏在目录抽屉内查看。原生深色与音量录屏的范围、参数和复查步骤见[转场与边界处理](design/transitions.md)。

## 独立接入

使用 [Node 与依赖清单](../package.json) 指定的工具链。`pnpm build` 构建 ESM、声明、样式和画廊。`pnpm test:consumer` 在临时目录离线打包和安装，输出 `dist/viquard-ui-0.1.0-dev.0.tgz`、`dist/native.html`、`dist/base.html`、`dist/enhanced.html` 和 `dist/optics.js`。制品设为私有，未发布。下面是由打包器解析的最小宿主用法。对比组合见 `tests/fixtures/consumer.mjs`。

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

同一实例只挂一次，重新挂载前调用 `abort()`。原生 `input` 表示预览，`change` 表示提交。拖动时可能收到多个预览，取消时恢复原值，无净变化不产生提交。数值均为有限数，默认范围 0 到 100、步长 1。基础样式 `@viquard/ui/base.css` 面向 C01、C03、C04、C08、C09、C19 的轻量接入组合。通用单滑块默认允许点击跳转。只需进度轨道时可设 `compact: true`，保留可访问标签。程序更新进度值后对范围输入派发 `vq-sync` 以同步外观。完整样式入口为 `@viquard/ui/style.css`。主机可以覆盖 `--vq-*` 变量。L0 消费页不加载光学模块。画廊为了可以整份复制，将光学脚本以未执行的数据嵌入 HTML，点击后才解码并初始化，字节已计入整页。

## 复核与证据边界

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm exec playwright install chromium webkit firefox
pnpm verify
pnpm test:visual
```

- `pnpm verify` 检查源码边界，严格编译一次，使用本轮生成的 `index.html` 校验文档链接，再执行单测、独立安装、浏览器回放，最后独占执行无加速诊断。单独运行 `pnpm spec:check` 时需要已有的画廊单页。校验前后对手写输入做摘要比对。`artifacts/verification.json` 记录源码摘要、单文件摘要、耗时和结果。没有 Git 基线，本地全检不签发正式制品。
- `dist/size.json` 分开记录整页和库的 gzip、Brotli、未压缩体积。六控件消费页使用从安装包解析的真实依赖和样式，含按钮、开关、单滑块、分段、标签和菜单。脚本与样式分别检查压缩上限。原生页仅用作浏览器控件的输入对照。
- `pnpm test:browser` 验证 Chromium、WebKit、Firefox。[浏览器清单](../tools/browser-plan.mjs)统一列出三个引擎的窗口布局与组件检查。整批超时按实际执行项每项 4 秒合计，最少 480 秒。至少有 8 个可用逻辑核心时，Chromium 和 Firefox 分别完成冷启动和布局检查，再并行运行独立功能用例。帧采样和虚拟时钟用例仍逐项运行。WebKit、专项测试、截图和后续性能诊断单独运行。每次操作仍默认限时 5 秒，帧间隔和性能预算独立检查。完整光学用例要求引擎确实成功创建 WebGL2。比较同一坐标有镜片和移开镜片时的黑白标尺色差与亮线位移，再让画布移交给滑块并主动丢失上下文。`tests/lettering.browser.mjs` 另外隔离镜片的倒像层、修改标题、检验移出顶部后的卡片文字更新。`tests/timing.browser.mjs` 重放按住、慢拖后停留与短点按，`tests/mobile.browser.mjs` 在 Chromium 中注入触控序列。局部光学检查只证明采样效果存在。`pnpm test:visual` 会额外保留截图。Chromium 自动扫描覆盖默认页面的明暗主题，独立的读屏验证仍需执行。
- `artifacts/pressure.json` 保存禁用 GPU 与 WebGL 的本机 Chromium 四倍 CPU 限速诊断。原生页、六控件页、L0 画廊和默认 L1 画廊分别做短距离反向拖动，记录开始与结束档位、回调间隔序列和最终提交。原生滑块有平台端帽，指针相对整个输入框的 40% 可能对应值 39。自定义轨道按有效长度验值 40。另开一次页面按住“周”约 1.25 秒，要求最后 500 毫秒无字稿重画。再往返拖动五次，记录弧边绘制、回调间隔、结束档位与最终选择。开关在桌面和 390 CSS px 三倍像素密度视口各跨过中点九次，要求松手前原值不变，松手仅有一次提交。回落中再次抓取，稳定后连续 450 ms 无重画和帧回调，取消后释放画布。两种视口都测分段和底栏。底栏完成 180 个移动事件后按住，稳定后 450 ms 的绘制与回调增量须同时为零，松开选中“喜欢”并回收画布。整页另做 100 次滑块重挂和 60 秒静置，静置计数针对页面 rAF 回调和 Canvas 2D 的 `drawImage` 和 `putImageData`。这不测浏览器内部合成、显存或功耗。
- 压力记录的 `tiers` 保存发生切换时的相对时间与累计画布写入数，`late` 保存超过或等于停顿阈值的帧序号、前后时间、当前档位和回调延迟。定位停顿时结合浏览器追踪判断先后关系，不能只看结束档位。
- 连续输入保留完整帧间隔。按下指针或通过键盘、辅助技术等方式激活控件时重新计时，分开统计锚点定位和下一次操作的滚动。独立回弹用调度时间和回调实际开始时间交叉判断，避免把绘制前的等待重复归给下一帧。计时器只提供整数毫秒时，单个时钟刻度不足以证明脚本超支。原始间隔和长任务记录不做扣减。
- L2 开关和滑块共用一个光学上下文。新手势接管画布后，前一个控件的回弹沿自身 CSS 投影完成。只有新交互可以移走正在使用的画布。[交接测试](../tests/timing.browser.mjs)在开关回弹过程中按住滑块，核对画布身份、挂载次数和静止时的位置。
- 画廊保持卡片参与正常布局，跨区滚动后第一下就能命中控件。按压样式只在命中控件上改变，图标继承本地变换。滚动区在渐隐遮罩外单独绘制焦点轮廓，跟随浮栏上下换位。菜单保留基础档的拖动阈值，松手时避免误选。[基础渲染检查](../tests/base-rendering.browser.mjs)覆盖拖动时切换档位、取消、深浅色选择背景、窄屏放大和长距离定位。[主按钮长按](../tests/basic.browser.mjs)在从分页返回的第一下检查按压反馈。
- 正式验收仍需[设备矩阵](engineering/performance.md)和[验证流程](verification.md)中的旧核显、低端 Android、真实 iPhone、触摸到首次正确呈现、长时热机与内存、屏幕阅读器和逐文件覆盖率证据。本机限速与 WebKit 回放不能代替这些记录。

## 独立宿主与增强光学

[37 组源码索引](design/sources.md) 按组件列出实现、样式和用例。四个公开组件入口保持不变。跨组件复用的定位、弹窗预算、行重排、可打断转场与偏好位于 DOM 层。以原生表单值和可见标签为准，投影仅供绘制。标签或图标更新会使投影缓存失效，无法投影时显示原文。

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
  } catch { if (!signal.aborted) lower() }
}
```

同一文档由宿主统一管理会话。档位降低或取消会话时回收画布，重新启用时创建新会话。读取和订阅使用两组独立的系统查询，避免同步读取吞掉变更通知。系统减少动态、降低透明度、高对比或页面隐藏时不会新建光学上下文。按需从 `@viquard/ui/dom/pressure` 引入 `monitor(signal, drop)` 估计连续活动帧的间隔，`drop(true)` 表示要求切至 L0。窗口刷新节奏只作为降档信号，实际呈现仍以设备追踪为准。弹窗在定位时按当前可见弹窗余量选择整面、边缘或静态材质。字稿、滚动投影、高光各有独立的局部面积上限。
