# 开发预览、接入和验证

[手册](../README.md) · [离线画廊](../index.html) · [验收依据](verification.md) · [里程碑](delivery.md)

## 查看效果

在浏览器打开根目录的 `index.html`。它是可复制的单文件，内含 72 组中文示例、SVG 图标和四种背景。无需联网、登录、CDN 或构建工具。页面内的搜索、上传、音频和编辑演示使用本地合成内容。手机可用能执行 JavaScript 的浏览器打开，系统文件预览器可能只显示静态内容。

1. 默认显示全部组件。按 `/` 搜索 `C04`、`Slider` 或“滑块”。切换分类保留未重置的输入，单卡圆箭头重新挂载当前示例。桌面侧栏或手机左上角菜单切换画质。按 Tab 移动焦点，Esc 退出浮层。
2. 点一下音量轨道的空白部分，数值应保持不变。轻点把手看抬升与回落。按住把手不动，确认蓝色圆端出现。慢拖、急停，再松手。按住开关拖到另一端，确认松手后才更改底轨颜色。双端范围允许重合。按住“周”慢慢拖向“月”，观察弧面经过笔画的瞬间，停在“月”后观察中心的字。再短点“周”，观察手指离开后的切换。见[原生对照与时机](research/interaction-evidence.md)。
3. 打开右上角“显示设置”，勾选“文字折射测试”。点“更改文字”，输入短标题。按住测试镜片，观察靠近边缘的笔画如何变形。松手回到拉动前的位置。打开“自由移动”，把镜片拖出测试区，移到卡片标题上，松开后滚动页面。点镜片旁的收回按钮、双击或按 Esc 收回。方向键微调 8 CSS px，Shift 加方向键移动 32，回车居中。点“增强光学”，再按三次“切换背景”。用同一格线比较静置、按住与释放。无 WebGL2 时回到 L1 并提示重试。
4. 在“级联菜单”用右键或“操作”打开，进入“移动到”的子菜单再展开“归档”，按 Esc 逐层后退。栏目导航、顶栏、播放器和滚动边缘在卡片内部滚动。手机将栏目放在下方，向下浏览收起为当前图标。宽屏将栏目和播放控制放到上方。城市选择器只在窄屏粗指针上采用底部面板。详见[平台与材质规则](design/ios27.md)。右上角切换主题、调整玻璃浓度及辅助偏好。系统强制的减少运动、降低透明度和增强对比度优先。启用任一辅助偏好会关闭光学。画廊刷新后默认请求 L1，基础宿主默认走 L0。

## 悬浮控件与静止折射

在 [C16](../index.html?theme=dark#C16) 内滚动曲目，停在字迹或分隔线经过玻璃边缘的位置，再点一下曲名展开或收起进度。点击曲目切歌并播放，暂停时点「下一首」只换曲目。进度和音量沿用同一个滑块，媒体进度条的静止外观缩小到 4 px 轨道和约 13 px 圆点，保留原有 44 px 操作高度。

- C10、C11、C16、C18、C32 通过 `scrollBar` 绑定滚动区域与悬浮控件。只有明确添加 `data-vq-reflect` 的短列表和表格可以投影。表格的外层容器为定位参照。每条投影在 L1 最多 48,000 像素，L2 最多 96,000 像素，内容离开玻璃后不占用空画布。C10 和 C16 展开或折叠时，折射条直接使用外壳的 Web Animations 进度，嵌套控件按相同关键帧抵消缩放。同一投影条复用已测量的行和同色扩散光，落稳后沿用最后一帧的字稿。字形与扩散光共用 72,000 像素的缓存上限，超出时直接绘制剩余行。视口离开、内容失效或隐私标记变化时释放缓存。控件和列表都静止时不轮询。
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

<a id="coverage"></a>
## 实现范围

37 个编号各有画廊实例。首列打开基础示例，新增能力的链接打开对应变体或联动。工作包取自[交付表](delivery.md)。按[源码索引](design/sources.md)定位绑定和装配。测试列列出对应的回归入口。验收列保留边界条件，真机和性能结论需另附记录。

- **已接入变体** 共 12 组。原有示例与新增示例分开挂载。详见[变体分镜与失败条件](design/component-variants.md)。
- **已接入联动** 共 6 组。请求、文件传输与权限使用本地模拟。另见[跨组件设计](design/compositions.md)。
- **补验证** 需要补齐边界操作或环境证据。**复测** 优先重跑有过自动简化、降档或采样缺口的场景。每次保留初始档、过程及终态。

| 组件 | 实施工作包 | 当前示例 | 实施状态 | 重点验收 | 测试入口 |
| --- | --- | --- | --- | --- | --- |
| [C01](../index.html#C01) 按钮 | WP01 | 添加、忙碌防连点、图标操作、[原位取消、失败重试](../index.html?example=C01) | 已接入联动 | 失败保留原宽与焦点，重试只执行一次 | [control-variants](../tests/control-variants.browser.mjs) |
| [C02](../index.html#C02) 筛选标签 | WP06 | 切换、删除、拖后回弹、相邻还焦 | 补验证 | 混合禁用及隐藏项，删除最后一项时读出组名 | [basic](../tests/basic.browser.mjs) |
| [C03](../index.html#C03) 开关 | WP01、WP02、WP05 | 点击、拖动预选、提交或取消 | 复测 | 默认档快速反向，记录第一次简化及降档前的帧 | [timing](../tests/timing.browser.mjs) |
| [C04](../index.html#C04) 滑块 | WP01、WP02、WP05 | 音量只抓把手，进度可点轨 | 复测 | WebKit 按住捕获抬升峰值，样本不足单列 | [timing](../tests/timing.browser.mjs) |
| [C05](../index.html#C05) 双端范围 | WP02、WP05 | 双输入联动、重合、键盘分离 | 补验证 | 重合后触摸选端、反向和只禁用一端 | [adjust](../tests/adjust.browser.mjs) |
| [C06](../index.html#C06) 步进器 | WP06 | 单步、手输、限值、表单复位、[按住连调](../index.html?example=C06) | 已接入变体 | 可选长按连调到边、失焦或取消立即停止 | [control-variants](../tests/control-variants.browser.mjs) |
| [C07](../index.html#C07) 选择框 | WP06 | 全选、半选、单选、重置同步 | 补验证 | 取消重置、动态移除和全部不可选时的汇总状态 | [basic](../tests/basic.browser.mjs) |
| [C08](../index.html#C08) 分段选择 | WP01、WP02、WP05 | 原生单选、滑选、键盘及字稿 | 复测 | 默认档提交后检查简化及降档，再验禁用槽、RTL 和放大连切 | [timing](../tests/timing.browser.mjs) |
| [C09](../index.html#C09) 标签页 | WP03 | 焦点与选中分离、手动激活、滑选 | 补验证 | 逐帧看反向时两端折射、字形、回弹及旧面板退场 | [nav](../tests/nav.browser.mjs) |
| [C10](../index.html#C10) 栏目导航 | WP03 | 片段链接、收展、重选保位、返回 | 复测 | 窄屏展开立即反向，核对历史、原行和画质全过程 | [platform](../tests/platform.browser.mjs) |
| [C11](../index.html#C11) 顶栏与面包屑 | WP03 | 大标题收折、路径菜单、返回 | 补验证 | 持焦祖先折入菜单或被移除时焦点有归处 | [transitions](../tests/transitions.browser.mjs) |
| [C12](../index.html#C12) 工具栏 | WP04、WP05 | 重命名、提交、撤回、更多命令 | 补验证 | 三至二至一再复原，途中反向或移除来源 | [nav](../tests/nav.browser.mjs) |
| [C13](../index.html#C13) 侧栏与抽屉 | WP03 | 常驻、窄容器抽屉、单份导航 | 补验证 | 大字号跨阈值往返，保留手动折叠和当前项 | [sidebar](../tests/sidebar.browser.mjs) |
| [C14](../index.html#C14) 折叠目录 | WP03 | 原生折叠、选择和中途反向、[键盘树与延迟子级](../index.html?example=C14) | 已接入变体 | 完整树单一入口、父子方向键与虚拟行焦点 | [layer-variants](../tests/layer-variants.browser.mjs) |
| [C15](../index.html#C15) 搜索栏 | WP03 | 展开、清除、取消、本地过滤、[搜索展开接异步补全](../index.html?example=C15) | 已接入联动 | 与补全联动，组字或关闭后旧结果不能夺焦 | [control-variants](../tests/control-variants.browser.mjs) |
| [C16](../index.html#C16) 迷你播放器 | WP03 | 播放、切歌、进度、滚动收展 | 复测 | 默认档滚动中展开再收回，分开记录前次压力和本次降档 | [platform](../tests/platform.browser.mjs) |
| [C17](../index.html#C17) 列表与详情 | WP03 | 同步路由、返回、位置恢复、[双栏与异步请求](../index.html?example=C17) | 已接入变体 | 慢加载可返回，晚到响应不能重写标题和焦点 | [layer-variants](../tests/layer-variants.browser.mjs) |
| [C18](../index.html#C18) 滚动边缘 | WP03 | 原生滚动、受控行投影、撤销授权 | 补验证 | 嵌套滚动、放大末行、复用行后无旧字影 | [scroll-refraction](../tests/scroll-refraction.browser.mjs) |
| [C19](../index.html#C19) 级联菜单 | WP01、WP04 | 右键、三级命令、逐层返回、[菜单接确认与编辑](../index.html?example=C19) | 已接入联动 | 直接转入确认或面板，期间焦点只转交一次 | [layer-variants](../tests/layer-variants.browser.mjs) |
| [C20](../index.html#C20) 信息浮层 | WP04 | 锚定、收藏、关闭 | 补验证 | 打开时移除触发器、缩放或 Tab 离开，旧层不夺焦 | [layers](../tests/layers.browser.mjs) |
| [C21](../index.html#C21) 悬停提示 | WP04 | 延迟悬停、键盘即显、Esc | 补验证 | 穿过间隙保持，提前移出取消，触摸首击执行 | [nav](../tests/nav.browser.mjs) |
| [C22](../index.html#C22) 确认对话框 | WP04 | 取消首焦、同步移除、撤销入口、[异步确认和后台警示](../index.html?example=C22) | 已接入变体 | 紧急警示与异步确认分流，失败留层且可重试 | [layer-variants](../tests/layer-variants.browser.mjs) |
| [C23](../index.html#C23) 城市选择器 | WP04 | 菜单、锚定选项、半高及全高面板、[面板草稿、放弃与保存](../index.html?example=C23) | 已接入变体 | 编辑面板保留草稿，软键盘和下拉不能隐式提交 | [layer-variants](../tests/layer-variants.browser.mjs) |
| [C24](../index.html#C24) 文本输入 | WP06 | 昵称、密码显隐和选区、多行增高 | 补验证 | 系统自动填充、真实输入法、错误关联及只读复制 | [data-interactions](../tests/data-interactions.browser.mjs) |
| [C25](../index.html#C25) 选择与补全 | WP06 | 地区下拉、城市本地过滤和键盘选择、[请求失效、空结果及重试](../index.html?example=C25) | 已接入联动 | 交错请求、空结果、失败重试和取消后迟到 | [control-variants](../tests/control-variants.browser.mjs) |
| [C26](../index.html#C26) 日期与时间 | WP06 | 双字段、范围校验、日历与时间 | 补验证 | 区分紧凑遮罩写回、桌面外点放弃和整表保存 | [calendar](../tests/calendar.browser.mjs) |
| [C27](../index.html#C27) 文件与拖放 | WP06 | 单图校验、拒绝保留、模拟取消、[校验接进度与重试](../index.html?example=C27) | 已接入联动 | 拖出、多文件、断线和重试后旧任务不能写回 | [feedback-variants](../tests/feedback-variants.browser.mjs) |
| [C28](../index.html#C28) 进度与加载 | WP06 | 可计量进度、忙碌、五格预览占位、[未知总量和骨架](../index.html?example=C28) | 已接入变体 | 未知进度转有值、骨架切内容，取消后无动画与播报 | [feedback-variants](../tests/feedback-variants.browser.mjs) |
| [C29](../index.html#C29) 通知与撤销 | WP06 | 常驻归档提示及撤销、[排队提示与持久横幅](../index.html?example=C29) | 已接入变体 | 限时通知与持久横幅分流，去重、暂停及找回 | [feedback-variants](../tests/feedback-variants.browser.mjs) |
| [C30](../index.html#C30) 异常与重试 | WP06 | 离线、空白、失败、无权限与模拟重试、[失权、帮助和重新授权](../index.html?example=C30) | 已接入联动 | 失权后拒绝旧成功，帮助和重新授权由宿主提供 | [feedback-variants](../tests/feedback-variants.browser.mjs) |
| [C31](../index.html#C31) 列表与选择 | WP07 | 三条等高静态单选行、[千行虚拟多选与批量操作](../index.html?example=C31) | 已接入变体 | 按业务键多选、卡片与虚拟复用，离屏撤掉旧标记 | [collection-variants](../tests/collection-variants.browser.mjs) |
| [C32](../index.html#C32) 表格与排序 | WP07 | 表头与首列固定、排序和调宽 | 补验证 | 千行稳定排序、RTL 横滚与放大后首列交界 | [scroll-refraction](../tests/scroll-refraction.browser.mjs) |
| [C33](../index.html#C33) 分页 | WP07 | 三页点按、擦动、横拖、历史恢复、[长分页与跳转](../index.html?example=C33) | 已接入变体 | 长页码、跳页、迟到和失败时恢复原页 | [collection-variants](../tests/collection-variants.browser.mjs) |
| [C34](../index.html#C34) 拆分与调整 | WP07 | 限幅、预设、键盘、取消、[收起与恢复](../index.html?example=C34) | 已接入变体 | 可折叠分栏收起前还焦，再开恢复有效宽度 | [collection-variants](../tests/collection-variants.browser.mjs) |
| [C35](../index.html#C35) 拖拽排序 | WP07 | 握把重排、横滑、上下按钮与位置播报、[边缘滚动与取消](../index.html?example=C35) | 已接入变体 | 长列表边缘滚动只在抓取时运行，撤销还原 | [collection-variants](../tests/collection-variants.browser.mjs) |
| [C36](../index.html#C36) 编辑器浮条 | WP07 | 示例段落格式、收起及还焦、[画笔和选区工具](../index.html?example=C36) | 已接入变体 | 选区避让、白板书写冻结、过期命令失效 | [collection-variants](../tests/collection-variants.browser.mjs) |
| [C37](../index.html#C37) 对话工具 | WP04 | 分合、停点、拉动回弹、独立菜单 | 补验证 | 中途反向再开菜单，记录双键边缘和还焦 | [union-actions](../tests/union-actions.browser.mjs) |
| [C38](../index.html#C38) 验证码输入 | WP06 | 原生单字段与分格玻璃外壳，粘贴或自动填充，聚焦对应格 | 复测 | 保留前导零，接受全角数字 | [fields](../tests/fields.browser.mjs) |
| [C39](../index.html#C39) 标签输入 | WP06 | 可删除的标签组与输入框，逗号或回车添加，空框退格删除 | 复测 | 组合输入期间不抢回车 | [fields](../tests/fields.browser.mjs) |
| [C40](../index.html#C40) 评分 | WP06 | 可用键盘选择的星级组，切换星级，显示文字反馈 | 复测 | 无光效时保留选中形状 | [fields](../tests/fields.browser.mjs) |
| [C41](../index.html#C41) 颜色选择器 | WP06 | 色板与系统选色器，选择色块或输入十六进制颜色 | 复测 | 非法值不覆盖上次结果 | [fields](../tests/fields.browser.mjs) |
| [C42](../index.html#C42) 滚轮时间选择 | WP06 | 小时、分钟两列和固定选择带，按步长滚动、拖动和点选 | 复测 | 取消拖动还原，支持键盘 | [fields](../tests/fields.browser.mjs) |
| [C43](../index.html#C43) 多选筛选器 | WP06 | 独立选择项和计数，切换或一键清空 | 复测 | 按原顺序提交 | [fields](../tests/fields.browser.mjs) |
| [C44](../index.html#C44) 数值与单位 | WP06 | 数字输入和单位列表，换算到基准量，保留小数 | 复测 | 空值不提交为零 | [fields](../tests/fields.browser.mjs) |
| [C45](../index.html#C45) 穿梭选择 | WP06 | 两栏选择清单，单项转移或整栏移动 | 复测 | 保留原有顺序和已选计数 | [fields](../tests/fields.browser.mjs) |
| [C46](../index.html#C46) 预约时段 | WP06 | 日期与时段两组选项，切换日期后重新校验空闲时段 | 复测 | 跳过已占用时段 | [fields](../tests/fields.browser.mjs) |
| [C47](../index.html#C47) 头像组与成员 | WP06 | 具名成员选择，活动成员显示身份与角色 | 复测 | 头像以外保留文字 | [fields](../tests/fields.browser.mjs) |
| [C48](../index.html#C48) 地址级联选择 | WP06 | 省、市、区县联动，上级改变时修正下级可用值 | 复测 | 不提交过期的下级地址 | [fields](../tests/fields.browser.mjs) |
| [C49](../index.html#C49) 密码强度 | WP06 | 原生密码框与等级提示，本地估计长度和字符种类 | 复测 | 不向镜片或事件复制输入值 | [fields](../tests/fields.browser.mjs) |
| [C50](../index.html#C50) 可拖动底部面板 | WP04 | 路线地图、把手和对话框，上拉展开、下拉收起或关闭 | 复测 | 可点把手、键盘切换和退出 | [surfaces](../tests/surfaces.browser.mjs) |
| [C51](../index.html#C51) 操作表 | WP04 | 菜单式对话框，收藏、创建副本、归档 | 复测 | 取消时不改变示例数据 | [surfaces](../tests/surfaces.browser.mjs) |
| [C52](../index.html#C52) 命令面板 | WP04 | 搜索框和命令列表，过滤后方向键导航、回车激活 | 复测 | Esc 退出，重命名还焦到输入框 | [surfaces](../tests/surfaces.browser.mjs) |
| [C53](../index.html#C53) 分享面板 | WP04 | 预览、文本与操作组，保存文件或复制本地文字 | 复测 | 剪贴板受限时可手动选择 | [surfaces](../tests/surfaces.browser.mjs) |
| [C54](../index.html#C54) 通知中心 | WP04 | 通知详情与未读计数，展开单条、批量已读 | 复测 | 保持可读的空状态 | [surfaces](../tests/surfaces.browser.mjs) |
| [C55](../index.html#C55) 多步向导 | WP04 | 分步选择和汇总，后退保留选项，完成后可重启 | 复测 | 当前位置使用数字表达 | [surfaces](../tests/surfaces.browser.mjs) |
| [C56](../index.html#C56) 轮播 | WP04 | 场景图和浮动控制条，横向轻扫、前后切换 | 复测 | 键盘选择两端，纵向滚动可用 | [surfaces](../tests/surfaces.browser.mjs) |
| [C57](../index.html#C57) 悬浮快捷按钮 | WP04 | 悬浮触发器与快捷项，展开后分别设置收藏、置顶和标记 | 复测 | Esc 或失焦时收起 | [surfaces](../tests/surfaces.browser.mjs) |
| [C58](../index.html#C58) 浮动工具坞 | WP04 | 图标导航与内容面板，联动切换内容和标签 | 复测 | 方向键与首尾定位 | [surfaces](../tests/surfaces.browser.mjs) |
| [C59](../index.html#C59) 图片预览 | WP04 | 预览对话框和浮动控制条，捏合、双击、缩放和平移 | 复测 | 按键缩放和复位 | [surfaces](../tests/surfaces.browser.mjs) |
| [C60](../index.html#C60) 手风琴 | WP04 | 一组可展开的标题，打开一个条目并关闭其余 | 复测 | 键盘移动焦点 | [surfaces](../tests/surfaces.browser.mjs) |
| [C61](../index.html#C61) 侧边检查器 | WP04 | 属性预览对话框，预览圆角、饱和度和应用改动 | 复测 | 取消时丢弃草稿 | [surfaces](../tests/surfaces.browser.mjs) |
| [C62](../index.html#C62) 可折叠侧栏 | WP07 | 具名导航和详情区，收起为图标列，切换栏目更新详情 | 复测 | 保持可访问名称和当前选项 | [collection](../tests/collection.browser.mjs) |
| [C63](../index.html#C63) 通知徽标 | WP07 | 角标及读数，增加通知与全部已读 | 复测 | 归零隐藏角标，播报已读 | [collection](../tests/collection.browser.mjs) |
| [C64](../index.html#C64) 时间线 | WP07 | 进度节点与时间信息，选择节点可查看对应阶段 | 复测 | 阶段顺序和文字不依赖颜色 | [collection](../tests/collection.browser.mjs) |
| [C65](../index.html#C65) 树形选择 | WP07 | 可搜索的层级列表，过滤后展开匹配组，选择完整路径 | 复测 | 无结果有提示，清空可恢复 | [collection](../tests/collection.browser.mjs) |
| [C66](../index.html#C66) 对话输入 | WP07 | 本地消息列表与输入区，回车或点按添加预览气泡 | 复测 | 拒绝空白，不把文字解析为 HTML | [collection](../tests/collection.browser.mjs) |
| [C67](../index.html#C67) 旋钮 | WP07 | 带指针的原生范围输入，根据极角转动，避开跨越死区跳变 | 复测 | 取消恢复初始值，键盘可调 | [collection](../tests/collection.browser.mjs) |
| [C68](../index.html#C68) 趋势图 | WP07 | 折线图、读数和范围输入，拖动同步游标与日期 | 复测 | 读屏可获取日期和数值 | [collection](../tests/collection.browser.mjs) |
| [C69](../index.html#C69) 倒计时 | WP07 | 计时读数和进度条，按单调时钟更新，支持暂停与延长 | 复测 | 重置或卸载时清除定时器 | [collection](../tests/collection.browser.mjs) |
| [C70](../index.html#C70) 代码块 | WP07 | 代码、复制按钮和结果提示，复制保留缩进 | 复测 | 拒绝权限时选择代码供手动复制 | [collection](../tests/collection.browser.mjs) |
| [C71](../index.html#C71) 图片对比 | WP07 | 左右裁切和范围输入，按分界线位置采样黑白与彩色底图 | 复测 | 无光学时仍保留裁切和键盘 | [collection](../tests/collection.browser.mjs) |
| [C72](../index.html#C72) 操作引导 | WP07 | 步骤按钮和局部说明，逐步推进或直接选中，Esc 退出 | 复测 | 退出后可从头开始 | [collection](../tests/collection.browser.mjs) |

| 跨组工作 | 入口 | 验证位置 |
| --- | --- | --- |
| 材质与调度 · WP02、WP04、WP08 | `core/quality`、`glass`、`apps/lab/optical.ts` | 黑白标尺、复用单个画布、上下文丢失、主动降档。`tests/quality.test.mjs`、`tests/optics.browser.mjs` |
| 交付与验证 · WP00、WP09–WP11 | `tools/build.mjs`、`tools/consumer.mjs`、`tools/verify.mjs` | 依赖反例、独立离线安装、无 GPU 操作、窄屏字号与无障碍，`tests/contracts.test.mjs`、`tests/mobile.browser.mjs`、`tests/accessibility.browser.mjs`、`tools/performance.mjs` |

**完成度按上表的操作理解。** 72 组都有可操作的页面实例。包内复用的是标记生成器、样式、行为和核心规则。部分组合的业务数据和状态仍属于实验场，例如分组路由、8 秒合成音频、文件上传和重试模拟、编辑器示例段落。示例不发送文件，不接真实服务，也不对外部编辑器正文取样。没有对兄弟项目执行迁移。

[新增组件的接入示例与材质接口](design/extended.md) · [原有控件采样范围](design/glass-coverage.md)

## 三档渲染

- **基础 L0** 保留原生表单、轻量变换和装饰层裁剪。按钮和输入框使用 `--vq-rest` 与 `--vq-contour` 确定静态底色和轮廓。底栏选中底与增强模式共用位置、宽度和填充图标，滚动或切换档位时保留命中位置。无实时模糊、WebGL 或 SVG 位移，停用分段字稿。[实际像素回归](../tests/base-rendering.browser.mjs)检查深浅主题、切换位置、控件可辨性和画布释放。辅助偏好覆盖材质和动效。
- **动效 L1** 使用可打断的弹簧。开关和滑块局部重建轨道。开关在抬升过程中分批构建弧面采样表，跨实例复用一份密度对应的表。单个活动把手的 2D 画布最多 174 × 114 像素，几何、轨道颜色和焦度均稳定时停止写入。该路径只使用自身颜色和轨道位置，无 2D 上下文或颜色格式无法解析时回退到 CSS 投影。分段按下后使用上限 72,000 像素的单行透明字稿，分色层复用同一组字形。中间直接保留原字稿，两端各最多采样 24 个窄条，只在端帽经过笔画时做局部拉伸和色散。超出限制、含子节点、换行或宽度不匹配的字稿退回原字。底栏只采样显式提供的文字和单路径图标。首次抬升时向局部 CPU 画布写一份字稿，仅读取这份字稿的透明度。中央直接插值，距弧边最多 12 CSS px 内沿曲面法线分别投影颜色通道。上下半区复用几何量，跳过没有笔画的部分。显示画布限为 331 × 177 像素，图文及材质合并成每帧一次像素写入。空间、字号或图标不适合采样时保留 CSS 图文层。滚动条边缘按实际滚动位置更新装饰。
- **文字折射测试** 首次开启时复用画廊海面照片并合成 SVG 背景和标题。平色与网格背景可用于独立校准。L1 使用两张局部 SVG 位移图。折射随抬升加深，窄边沿反射方向从同一背景的缩小副本取色。移出测试区时，仅将相交的画廊片段投影到不可交互的影子树中。排除可编辑区、口令、文件名、输入值和媒体。页面镜片是受限演示，不能保证任意布局、嵌套滚动或动态内容完全对齐。
- **光学 L2** 选择增强光学或打开 [Liquid Glass 演示](../index.html?specimen=glass) 后创建一个 WebGL2 上下文。标题按实际字形和基线绘入 1536 × 800 的 sRGB 纹理，与背景一起采样。每次修订分 20 条上传，每帧最多一条 40 行、240 KiB 的图像。完整前显示 L1 预览。六级纹理用于按入射角或材质调整清晰度。圆镜从同一曲面计算透射、反射和菲涅耳权重，拖动形变会同时校正底图坐标与法线。见[模型和实验](research/liquid-glass.md)。C03–C05 交互时接管同一个小画布，按当前轨道几何、抬升、速度与光照渲染。色散集中在斜面上。分段和页面镜片沿用局部路径。
- **资源与失效** 拖动不捕获全页。空闲和稳定按住时停止调度，取消或偏好改变会回收临时字稿。面积、缩放和字节上限来自[预算源](../spec/budgets.json)。开发预览从 60 Hz 起估计连续活动间隔，稳定的更快节奏才会收紧目标。拖动与滚动观察连续帧，独立回弹同时检查前一帧的脚本开销，单次滚动后用于收尾的空回调不计入连续输入。默认勾选“保持 L2 光学”。L2 连续慢帧优先缩减色散、降低下一块活动画布的采样密度，保留当前手势。最后一次压力信号后约 6 秒解除临时预算。取消勾选后允许持续超载降档，严重停顿可直接回到 L0。WebGL2 启动失败或上下文丢失时仍回退至 L1，辅助显示优先使用 L0。

**保留的限制**包括三件及以上物体连续融合、视频光学、任意网页像素采样，以及 Apple 系统反射的精确还原。其余组件主要依靠表面光照、变形和层次过渡。脚本按需共享帧时钟。独立构建的可选脚本有自己的时钟。跨所有绘制路径的统一读写阶段、全页合计 GPU 成本、分阶段恢复与设备准入仍需验证。浏览器需支持现代 DOM、Pointer Events、AbortController、原生对话框等。目标是让旧硬件运行可维护的浏览器。未验证十年前发布的浏览器版本。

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

### 复用变体与联动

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

`pnpm test:consumer` 会先把临时包安装到独立目录，从导出映射解析上述入口并核对样式。另见[入口与切换回归](../tests/example-gallery.browser.mjs)和[逐项操作](design/component-variants.md)。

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
- [档位记录](../tests/tier-history.mjs)在 `platform` 和 `timing` 启动时同时跟踪根节点、手动指令、状态文案和首次细节简化。前者只允许按顺序手动选择 L0 和 L1，后者只允许手动选择 L2。出现自动降档、光学不可用或短暂简化均报错，即使最后恢复到预期档位。真实时钟与逐帧截图分开执行。
- 单独复测用 `pnpm test:browser chromium --case=platform` 和 `pnpm test:browser chromium --case=timing`。引擎可替换成 `firefox` 或 `webkit`。每轮按这个顺序串行运行并保留两份完整输出。比较同一份构建的多轮结果，区分首次细节简化、自动降档及没有足够采样帧的按压。若某组提前退出，后续步骤属于未覆盖。
- 连续输入保留完整帧间隔。按下指针、激活控件及切换滚动容器时分开计时，避免把页面定位和播放器列表的滚动拼成一次长停顿。共享队列中，独立回弹只承担请求了后续帧的回调成本。若总工作耗时占满一个刷新周期，仍按总耗时计入。独立回弹只计相邻两次 rAF 时间区间和实际回调开始时间区间的交集，且计时不低于上一次的实际绘制耗时。例如 rAF 从 32 到 88 ms，而回调从 89 到 145 ms，两段没有交集。上次画了 9 ms 就按 9 ms 核算，画了 55 ms 仍会触发紧急回退。脚本占比使用完整计入时长作为分母，超过 12% 才归因。脚本本身占满一个刷新周期时始终计入。画廊发生自动降档后，悬停在状态文字上可查看触发类型、刷新周期、原始和计入时长、上帧脚本耗时。计时器只提供整数毫秒时，单个时钟刻度不足以证明脚本超支。原始间隔和长任务记录不做扣减。
- L2 开关、滑块、双端范围与登记了底图的分段选择共用一个光学上下文。新手势接管画布后，前一个控件的回弹沿自身 CSS 投影完成。只有新交互可以移走正在使用的画布。[交接测试](../tests/timing.browser.mjs)在开关回弹过程中按住滑块，核对画布身份、挂载次数和静止时的位置。
- [拖动回归](../tests/adjust-drag.browser.mjs)核对 C08 字形边缘、换向跟手、松手提交，以及 C04 小步慢拖、快速折返、满量程端点和松手释放。连续移动时每次呈现只更新一次同一控件的光学状态。[静止高光测试](../tests/adjust-glint.browser.mjs)验证不同按压位置会改变弧边照明，中心轨道读数保持稳定。
- 画廊保持卡片参与正常布局，跨区滚动后第一下就能命中控件。按压样式只在命中控件上改变，图标继承本地变换。滚动区在渐隐遮罩外单独绘制焦点轮廓，跟随浮栏上下换位。菜单保留基础档的拖动阈值，松手时避免误选。[基础渲染检查](../tests/base-rendering.browser.mjs)覆盖拖动时切换档位、取消、深浅色选择背景、窄屏放大和长距离定位。[主按钮长按](../tests/basic.browser.mjs)在从分页返回的第一下检查按压反馈。
- 正式验收仍需[设备矩阵](engineering/performance.md)和[验证流程](verification.md)中的旧核显、低端 Android、真实 iPhone、触摸到首次正确呈现、长时热机与内存、屏幕阅读器和逐文件覆盖率证据。本机限速与 WebKit 回放不能代替这些记录。

## 独立宿主与增强光学

[72 组源码索引](design/sources.md) 按组件列出实现、样式和用例。保留前四个公开入口，新增 fields、surfaces 与 collection。跨组件复用的定位、弹窗预算、行重排、可打断转场与偏好位于 DOM 层。以原生表单值和可见标签为准，投影仅供绘制。标签或图标更新会使投影缓存失效，无法投影时显示原文。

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
