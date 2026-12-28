# ViquardUI · Web Liquid Glass

[统一配置与发行](docs/design/configuration.md) · [配置文件](viquard.config.json) · [MIT 许可证](LICENSE)

[运动中的玻璃与手势接管](docs/design/live-material.md) · [玻璃边缘](index.html?glass=1#C13) · [级联菜单](index.html?glass=1#C19) · [工具坞](index.html?glass=1#C58)

**[体验 Liquid Glass](index.html?specimen=glass)**　拖着圆镜划过字母边缘，再切换到「标尺」，观察镜外色条在窄边中的反射。切到「标准」对比背景散射，切到「融合」拖动波形按钮。按 Esc 回到画廊。这个入口会请求增强光学，设备或辅助显示偏好不允许时自动回退。参见[研究、光路与像素验证](docs/research/liquid-glass.md)。

**[打开组件画廊](index.html)**　直接用浏览器打开本地文件，72 组示例、四个应用场景、图标、背景与可选光学引擎都在这个文件内。桌面和手机可以离线使用。点击卡片右上角的铅笔可以改文字、加附注。圆箭头只重置操作状态，恢复原文请进编辑器。修改仅保留在本页。

[桌面组件切换与反抓](docs/design/desktop-continuity.md) · [分段选择](index.html?glass=1#C08) · [列表返回](index.html?glass=1#C17) · [命令面板](index.html?glass=1#C52)

[深色玻璃、形变和神奇移动](docs/design/shared-motion.md) · [检查器与动效实测](docs/research/glass-curves.md) · [直接调整圆角和饱和度](index.html?glass=1#C61)

**[试用 12 个变体和 6 组联动](index.html?example=all)**　也可以从侧栏「变体与联动」进入。点卡片上的「基础」可退回原例。先试[异步搜索](index.html?example=C15)、[保留草稿的编辑面板](index.html?example=C23)和[千行多选](index.html?example=C31)。请求与权限在本地模拟，选择文件不会上传。详见[操作步骤与验收](docs/design/component-variants.md)。

[试用级联菜单](index.html?theme=dark#C19)　打开「操作 → 移动到 → 归档」，再按 Esc 逐级返回。在[彩色背景](index.html?theme=dark&glass=1#C19)下观察菜单里的光影。[城市选择器](index.html?theme=dark#C23)在桌面直接列出选项，点外部或按 Esc 保留原值。窄屏触控下，拖把从全高下拉回到半高。用关闭按钮或点外部退出。参见[菜单的视觉依据与键盘行为](docs/design/menus.md)。

[拉动玻璃镜片](index.html?theme=dark&specimen=pull)　按住镜片拉过船尾的水纹，停住再松手。镜片会弹回按下时的位置。打开「自由移动」可以把镜片留在卡片上。也可以拉动[收藏按钮](index.html?theme=dark#C01)、[工具栏](index.html?theme=dark#C12)和[菜单](index.html?theme=dark#C19)。参见[拉拽和回弹的逐帧观察](docs/research/elastic-pull.md)。

[拖动筛选标签](index.html?theme=dark#C02)　把「设计」轻拉到「开发」上方。两枚标签的边缘保持独立，下面的文字经过玻璃时变柔和。松手回位，原有选择保持不变。也可以试试[顶栏的独立图标按钮](index.html?theme=dark#C11)。

[对话工具](index.html?theme=dark#C37)　两枚按钮默认分开。拉动波形时「…」停在原位，松手后恢复间距。分合实验只接受显式操作，可以轻点波形或调节下方滑块。「…」打开对话菜单，示例只修改画廊内的临时对话。

[试用迷你播放器](index.html?theme=dark#C16)　滚动曲目后停下，观察字迹经过边缘时的弯曲。点曲名展开或收起进度。也可以在[尺寸与样式](index.html?theme=dark#variants)里缩放「蓝调时刻」，观察照片在悬浮工具栏里的变化。

### 直接试组件

- [切换控件颜色](index.html?theme=dark&accent=rose)　在第一组标题旁或显示设置中选择颜色，观察开关、音量、范围与分段。彩色圆点恢复各控件的系统配色。
- [侧栏和目录](index.html?theme=dark#C13)　在桌面收起再展开，试着半途反向。手机上打开抽屉后选中条目，或用 Esc 返回。画廊侧栏和示例侧栏可独立操作。
- [滚动边缘](index.html?theme=light#C18)　在组件内滚动内容，再打开显示设置并滚动画廊，观察玻璃边缘和中心的可读性。试用“降低透明度”检查纯色回退。

### 可操作的应用场景

- [音乐资料库](index.html?theme=dark#music)　右键或长按封面，将一首曲目插到队首，拖动进度并打开音量。六段音乐在本地合成。
- [文稿编辑](index.html?theme=dark&rail=0#document)　选择模板、改文字和段落，尝试格式检查器和撤销。
- [项目导航](index.html?theme=dark&rail=0#project)　双击固定标签，修改示例 JSON，观察预览和校验。
- [尺寸与样式](index.html?theme=dark#variants)　并排操作三档尺寸、材质与颜色。手机可以单列浏览。

卡片标题支持右键、长按和省略号菜单。选择“添加到常用”后从侧栏直达。示例状态保留在当前页面中。编辑器链接默认收起画廊侧栏，可用窗口左上角的侧栏按钮展开。查阅[场景与组件规范](docs/design/studio.md)和 [Apple 应用资料索引](docs/research/apple-app-patterns.md)。

先按住音量把手不动，观察蓝色轨道露出。拖一段停住，再松手。然后在“分段选择”里从“周”慢慢拖到“月”，看左右圆弧扫过笔画的瞬间。音量从把手起拖，点空轨不改值。迷你播放器可点轨道跳转。手机从左上角切换分类和画质，桌面按 `/` 搜索。

画廊默认只展示组件。需要检查字形时，打开右上角“显示设置”里的“文字折射测试”。点“更改文字”输入短标题，打开“自由移动”可以把测试镜片拖到卡片标题上。点“增强光学”，连续三次“切换背景”可在黑白标尺上观察色散。

**首个正式版 · 1.0.0。** 源码入口默认 L1。[开启彩色衬底和 L2](index.html?glass=1) 可查看全部效果。离线组件展示文件默认启用 L2 并勾选“保持玻璃档位”。基础宿主仍可独立运行 L0。参见[原生交互对照](docs/research/interaction-evidence.md)和[实现范围、接入与实测方法](docs/implementation.md)。尚无 2016 年电脑或低端手机实机验收成绩。

### 新增的 35 组组件

[输入与选择](index.html?glass=1#C38) · [弹层与快捷操作](index.html?glass=1#C50) · [侧边检查器](index.html?glass=1#C61) · [折叠侧栏](index.html?glass=1#C62) · [对比图片](index.html?glass=1#C71)

[新组件与玻璃接入](docs/design/extended.md) · [原有组件的材质覆盖](docs/design/glass-coverage.md)

### 提交改动

[GitHub 协作与合并](docs/engineering/github.md) · [检查记录](https://github.com/ViquardProject/ViquardUI/actions/workflows/verify.yml)

从 `main` 创建任务分支，例如 `fix/slider-focus`。开发中保留草稿，准备好后再请求检查。转为可审查状态后，GitHub 按整个 PR 的差异选测。若摘要列出本机渲染任务，在已审阅、已推送的分支执行 `pnpm verify:pr`。纯文档改动由 GitHub 自动检查。两项检查通过且讨论解决后使用 Squash 合入。

### 修改后重新预览

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm lab
```

要查看逐帧数据，构建完成后执行 `node tools/curve-study.mjs`，打开 `dist/Liquid-Glass-Motion-Study.html`。选择动作后可拖动时间轴，蓝线表示曲线，橙点表示留出的录屏样本。

构建同时输出可单独打开的 `dist/Liquid-Glass.html`。安装 Chromium 和 FFmpeg 后运行 `node tools/record-glass.mjs`，可以重新采集六段浏览器操作并生成 MP4。可用 `CHROMIUM` 指定浏览器可执行文件，用 `VQ_OUTPUT` 指定输出目录。录制使用受控的浏览器时钟，播放帧率不代表设备持续渲染速度。

使用 Node 24.18 和 pnpm 10.34.5。本地服务默认只监听 `127.0.0.1:4173`，每次请求读取根目录最新的 `index.html`。构建后刷新浏览器即可。网页用户无需安装开发环境。单独操作全屏底栏可访问 `/dock.html`，与 C10 使用相同的组件和输入逻辑。本地逐帧对照入口是 `/compare.html`。逐帧对照依赖本地 `artifacts/` 录屏存档，新克隆只包含独立画廊和最小验证夹具。原生侧沿用存档，网页侧按相同时间点采集本次场景版。36 个组件共 89 组动作，含 [Mac 与 iPhone 录屏、字体和材质规范](docs/design/platform-type.md)及[六组收回动作与浮层材质说明](docs/design/selection-motion.md)。设置中可调玻璃浓度，按需进入逐帧对照，支持同时查看早期基线。用 `/compare.html?component=mac-menu` 查看 AppKit，`/compare.html?component=ios-close` 查看手机三级收回，`/compare.html?component=C33` 比较分页，`/compare.html?component=C23` 比较手机选择器。桌面选择器在按钮旁打开。用 `/fast-switch.html` 查看快速开关，用 `/controls-replay.html` 查看滑块、分段与底栏。深色对照在 `/dark-replay.html`，音量点击与长按在 `/volume-replay.html`。可用方向键逐帧走，或切换到四分之一倍速。画廊不会预载这些文件。完整脚本见 [package.json](package.json)。

### 验证连续输入时的画质

构建完成且已安装 Playwright 对应浏览器时，运行 `pnpm test:pressure`。也可以用 `pnpm test:pressure chromium` 单测一种引擎。每个引擎依次跑四轮 C35、C17、C23、C31，每项使用新页面并保留默认保护。日志中 `Gesture complete` 表示操作断言结束，`PASS` 还要求没有降档、简化或画质警告。[检查步骤和录屏出处](docs/design/gesture-pressure.md)

## 先看三个决定

1. **先让 2016 年前后的 4 GB 核显电脑和低端手机能完整操作。** 用户按下即有反馈，拖动不等加载，键盘可以接手，取消与保存由真实控件负责。无硬件加速也必须有完整路径。第一批就拿旧硬件验证，不把兼容性留到发布前。
2. **动效属于控件，光学按来源和成本选择。** 基础玻璃用静态高光、透明和轻量变换。增强时复用弧边并跟踪速度。受控轨道、字形、图片和媒体才可申请局部真实位移。任意页面不做整页截图，不让输入依赖 GPU。
3. **画面和速度一起验。** 统一记录应该折射的对象、实际呈现和降档原因。不能靠删掉效果取得好看的帧率。平均 FPS 不能代替真实输入到画面的延迟，模拟器不能代替实体机。

| 用户在做什么 | L0 基础 | L1 增强 | L2 局部光学 |
| --- | --- | --- | --- |
| 拿起把手拖动 | 把手变透，真值与端点跟手 | 速度形变，预计算端帽重建弯曲轨道 | 受控底图按曲率采样，窄边色散与动态高光 |
| 在多个选项间切换 | 单个选区移动，焦点和提交准确 | 不等宽弹性吸附、随时反向 | 允许局部字形边缘弯折，保持最终文字清晰 |
| 按钮打开菜单 | 锚点对齐、立即能操作 | 单一轮廓展开、边框与厚度一起变化 | 小范围组内合并、分裂，大面阅读优先 |
| 向下滚动再反向 | 稳定遮罩，栏位收起与恢复 | 共享时间和几何，环境明暗适应 | 仅可靠更新的源跟随，禁止旧截图假装实时 |

控制逻辑、文字、权限、焦点和无障碍在三档完全一致。低配置下有意减少的是装饰性计算。未经测量，不能承诺任意设备零掉帧或与 Apple 原生逐像素相同。

## 查阅手册

| 要解决的问题 | 文档 |
| --- | --- |
| 每组已做什么、还缺什么、由谁跟进 | [逐项清单与测试入口](docs/implementation.md#coverage) · [优先次序](docs/delivery.md#follow-up) |
| 怎样复测长列表、树、异步确认等变体及联动 | [变体分镜与失败条件](docs/design/component-variants.md) |
| 颜色选择、编辑检查器和三个模拟宿主 | [跨组件设计与职责](docs/design/compositions.md) · [试用三份交互提案](docs/design/fixtures/hosts.html) |
| 播放顺序、音量、待播队列与紧凑控制 | [音乐资料库](docs/design/studio-music.md) |
| 文稿模板、排版和右侧检查器 | [文稿编辑](docs/design/studio-document.md) |
| 文件、标签与预览 | [项目导航](docs/design/studio-project.md) |
| 并排调整控件样式与大小 | [尺寸与样式](docs/design/studio-variants.md) |
| 第一批做什么、后续能否并行、怎样放行 | [12 个工作包与验收清单](docs/delivery.md) |
| 旧电脑和手机要达到什么水平、什么时候降档 | [设备、帧预算和动态策略](docs/engineering/performance.md) · [压力测试与耗时分析](docs/engineering/pressure.md) · [机读预算](spec/budgets.json) |
| 72 组组件对应的样式、动效、示例和验收代码 | [源码索引](docs/design/sources.md) |
| 每个控件的响应、弱机表现与失败情形 | [72 组组件和 4 组联合分镜](docs/design/components.md) |
| 跟手、打断、滚动、弹簧和焦点如何实现 | [动效与输入规范](docs/design/motion.md) |
| 标签切换、标题折叠和滑块端点如何处理 | [组件转场与边界处理](docs/design/transitions.md) |
| iOS 27.3 的录屏、平台分流与实际玻璃档位 | [平台规范与对照方法](docs/design/ios27.md) |
| 侧栏如何靠边、底部放哪些信息 | [画廊导航](docs/design/gallery-navigation.md) |
| 三级菜单如何排列、定位、后退 | [菜单与子菜单](docs/design/menus.md) |
| 输入、进度与拖动如何保留响应 | [输入与数据动效](docs/design/field-motion.md) |
| 颜色、动态高光、折射、色散和轮廓如何计算 | [材质与光学](docs/design/materials.md) |
| 谁持有状态，谁控制硬件与资源 | [架构和渲染生命周期](docs/engineering/architecture.md) |
| 使用哪些工具、哪些可以不加载 | [工具与构建方案](docs/engineering/tools.md) |
| ViquardSystem、Learn、AsterEditorNew 哪些规则适用 | [工程与交付规范](docs/engineering/standards.md) |
| 怎样判断真实折射和流畅度 | [验收夹具、真机流程与记录格式](docs/verification.md) |
| 官方视频、Glisse 实操和两种 HTML-in-Canvas 实现 | [交互与渲染证据](docs/research/interaction-evidence.md) |
| 对话工具如何分别拖动、回弹和融合 | [玻璃分合的逐帧观察](docs/research/liquid-drag.md) |
| 另外七个开源项目的实现、取舍及复测方法 | [开源项目源码对照](docs/research/web-implementations.md) |

## 当前可执行项

用 Node 24 在根目录运行 `node tools/check-plan.mjs`。它无需安装包或下载浏览器，只核对手册结构、覆盖关系、资源表和本地资料。用 `node --test tools/check-plan.test.mjs` 跑拒绝样例。技术工具和开发命令的规划见[工具清单](docs/engineering/tools.md)。

可直接打开[静态滤镜对照页](docs/research/fixtures/offset.html)。它是背景采样能力的研究夹具。对照原始的 [Chromium 截图](docs/research/fixtures/chromium145.png) 与 [iOS 模拟器截图](docs/research/fixtures/safari-ios26.3.png)，重点看第三行是否像第二行一样发生位移。

正式开发按工作包原位维护规范。预算只改机读源并同步表格和正反例。新设备、浏览器、组件和依赖必须加入相应的适用条件与验证，未测保持未测。
