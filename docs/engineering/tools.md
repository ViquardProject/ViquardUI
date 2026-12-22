# 工具、构建与实验环境

[总览](../../README.md) · [工程规范](standards.md) · [验证方法](../verification.md) · [开发次序](../delivery.md)

实际开发工具已按[依赖表](../../spec/dependencies.json)及[锁文件](../../pnpm-lock.yaml)登记。以下保留完整选型和升级条件。现有开发预览的已执行范围见[实现清单](../implementation.md)，网页用户无需安装开发工具。

## 1. 优先采用什么

| 用途 | 起步选择 | 边界与升级条件 |
| --- | --- | --- |
| 规范源 | UTF-8 Markdown、JSON，Git 审阅 | 状态、预算和依赖集中维护。合订阅读版由源文档生成，不能直接编辑生成副本 |
| 构建环境 | Node 24.18.0、pnpm 10.34.5、TypeScript 6.0.3、Playwright 1.58.2 | 升级前核对可取得性、维护情况、各 OS 架构、浏览器二进制和许可，选定精确版本，锁文件、CI 和本机统一。旧 Playwright 内置引擎不能替代当前发行浏览器 |
| Web 编译 | 严格 TypeScript、tsc 多项目引用、显式 ESM 子路径和声明文件，原生 CSS | 产物保持入口隔离。检查入口在目标浏览器解析，单独检查用到的 Web API。若模块瀑布或尺寸失败，先用预先锁定的 esbuild 对比最小消费页，证明净收益再引入构建器 |
| 运行时 | 原生 HTML、CSS、标准事件与可选 WebGL2 GLSL ES 3.00 | 无常驻框架、外部 CDN、Wasm 或整页截图引擎。动效求解为可重放纯函数。SDF 只在局部镜片中计算 |
| 设计变量 | JSON → 静态 CSS 变量、只读 TypeScript 表和文档 | Node 生成器检查引用循环、单位、默认值、对比、范围和主题完整性。无意义的小数变化也须可重建。后续原生导出另立消费者验证 |
| 静态检查 | tsc、TypeScript AST 边界检查、Prettier、ESLint 与 CSS 规则 | 工具装配前先评估并锁定插件。拒绝隐式布局读取、未释放监听、动画重写真实值、全局覆盖和热路径分配。动态问题另用 trace 检查 |
| 函数与合同测试 | [node:test](https://nodejs.org/download/release/v24.18.0/docs/api/test.html)、assert、固定种子、可注入时钟 | 先编译测试目标。TS 与参考数学计算相互独立。V8 覆盖映射回手写文件，检查未加载文件是否入分母。CSS 与着色器用实际画面 |
| 浏览器 | [Playwright](https://playwright.dev/docs/browsers) 的 Chromium、WebKit、Firefox，另测发行浏览器和系统 Safari | 使用真实输入与可访问树，时钟测试与计时测试隔离。移动视口或 WebKit 仅作工程证据。跨引擎固定同一合成底图和动作 |
| 可访问性 | axe-core 开发态扫描，VoiceOver、TalkBack、NVDA 实操 | 自动检查后再验证焦点接力、读屏值、缩放、颜色、中文输入、拖动替代与键盘逃生。辅助脚本不能进入用户包 |
| 视觉与性能 | 无损 PNG、合成标尺、局部差异、浏览器性能轨迹和系统呈现记录 | 测量工具在实验场独立加载。PNG 解码和色彩换算固定算法。高频性能回放不混入截图、像素回读或逐事件日志 |
| 发行与体积 | pnpm pack、干净宿主、Node zlib、文件清单和内容摘要 | 分开报传输、解析、运行和 GPU 成本。不能用压缩后包大小估算显存。发布用已验的同一份制品 |

Web 上的旧硬件不承担 Node、TypeScript 和浏览器测试工具的系统要求。对浏览器编译先检查 [TypeScript 的 target](https://www.typescriptlang.org/tsconfig/target)，再在禁用可选 API 的真实页面验证。产物中不允许用大型 polyfill 模拟 GPU 或把不支持某种效果处理为整页错误。

## 2. 第一套工具链如何落地

1. 先提供允许的目录、包边、导出、生成输入、浏览器引擎和命令清单。建立一份会失败的最小非法项目，含跨包内部路径、反向导入、未锁第三方模块、首屏加载高级模块和多余入口。
2. 用干净目录验证工具链与锁。CI 使用 `pnpm install --frozen-lockfile`，明确允许运行的安装脚本。锁定浏览器版本和下载来源。生成命令在临时目录重建并比较，常规校验不修改工作树。
3. 建立单一任务图。每个任务声明输入、上游、工作目录、输出、超时、预计耗时、是否需独占设备和证据保留规则。所有快捷入口最终展开到同一图。先打印将执行和跳过的原因。
4. 在一个独立宿主页测试生产包及 CSS 的层叠顺序、主题覆盖、禁用内联脚本、禁外部网络、SSR 重挂、重复安装、样式丢失和动态模块失败。静态样式使用限定作用域的类与 `--vq-` 前缀，禁止覆盖宿主 body 或重置全站样式。
5. 可选功能使用独立打包入口。只需 L0 的消费者依赖图中不能有 GPU 实现。通过构建产物扫描与浏览器首屏请求两种证据确认。资产默认同源、无远端字体和未声明遥测。

## 3. 入口与失败语义

| 入口 | 状态与职责 | 产出 |
| --- | --- | --- |
| `node tools/check-plan.mjs` | **已提供**。无依赖检查 Markdown 相对链接、表格、组件与用例覆盖、工作包前置、预算和研究资料 | 规划摘要。失败以非零退出，不能签发产品回执 |
| `pnpm spec:check` / `pnpm lint` | 已提供。分别核对手册、预算和源码依赖边界，含核心无 DOM 类型检查 | 规格与边界结果 |
| `pnpm build` / `pnpm lab` | 已提供。严格编译、打包、生成单文件画廊和本地服务 | ESM、CSS、类型、体积和固定入口 |
| `pnpm test` / `pnpm test:consumer` | 已提供。构建后运行纯函数、合同与拒绝用例，单独打包离线安装 | 测试记录和独立消费页 |
| `node .github/ci/plan.mjs origin/main` | 预览已提交差异的测试范围。缺少基线或差异为空时停止 | 基线、候选、路径与分组 |
| `pnpm verify:pr` | 在已审阅的任务分支验证选中的图形用例，见 [GitHub 协作](github.md) | PR 头提交的渲染状态及本地记录 |
| `pnpm test:browser` / `pnpm test:visual` | 已提供。三引擎行为与标尺像素，后者另外输出预览图 | 交互、局部对照、Chromium 自动无障碍扫描 |
| `pnpm bench:local` | 已提供。独占运行，依赖消费页。关闭图形加速并限制 CPU | 间隔、终值、静置回调，限本机诊断 |
| `pnpm bench:gate` | 拟建。只读核对原始计量、目标档和实机回执 | 各设备与场景的达标、失败及无证据项 |
| `pnpm verify` | 已提供。本地检查、私有打包、隔离安装、浏览器回放、压力诊断和源码快照比对 | 本地检查摘要。设备成绩单独保留 |

把不相关的独立检查并行，计时与热机任务独占机器。CI 的检查脚本与被测改动分开验证。开发工具成本遇到突增先分析缓存、重复任务和触发面，禁止靠减少强制样机或覆盖项目降低成本。

## 4. 真机取证工具

| 环境 | 推荐工具 | 读取内容和限制 |
| --- | --- | --- |
| Chromium 桌面及远程 Android | [DevTools Performance](https://developer.chrome.com/docs/devtools/performance/reference)、Layers、Rendering、User Timing | 首次按压、主线程、样式与绘制、部分呈现、长帧、图层与内存。CPU 限速用于快速筛查，不能模拟旧 GPU 或持续热降频 |
| Android 系统 | [Perfetto FrameTimeline](https://perfetto.dev/docs/data-sources/frametimeline)、系统 trace 和外部拍摄 | 设备提供数据源时对齐预期帧、实际呈现和合成器。浏览器表面无法细分到某控件时增加可见同步标记。低系统版本缺失时不得臆测 |
| iPhone、iPad 和 macOS | [Safari Timelines](https://webkit.org/web-inspector/timelines-tab/)、Instruments、系统能耗和外部拍摄 | 渲染、脚本、CPU、内存、输入到显示。远程检查与低开销计量分轮记录 |
| Windows | 浏览器 trace、WPR/WPA、[GPUView](https://learn.microsoft.com/en-us/windows-hardware/drivers/display/using-gpuview) | 对齐 CPU 排队、GPU 提交和桌面合成。只有宿主总量时不能声称精确拆出单个组件 |
| Linux 与 Firefox | Firefox Profiler、浏览器图形配置、系统跟踪和外部拍摄 | 核实软件与硬件合成、滚动和主线程是否分离。记录图形会话及驱动 |

对媒体使用 [requestVideoFrameCallback](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback) 或受控来源通知。对动画使用 [requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) 的时间戳，并为后台与恢复另立测试。两者都不证明屏幕已经显示。实验环境使用手工命名的事件、局部修订和场景标识，将原始 trace 与脱敏摘要分开保存。

## 5. 何时重新评估技术路线

- SVG 背景位移只有通过特定浏览器的移动、裁剪、颜色和长页成本测试才可进入实验名单。基础方案不依赖此结果。
- WebGPU、Worker 与 HTML-in-Canvas 只有在同设备、同画面、相同控制事件下改善尾延迟或能耗，且加载失败可退回时才提案。新增后端必须给出旧设备会下载多少额外字节的实证。
- 若瓶颈是布局或输入队列，先改批处理和宿主装配。若瓶颈是共享显存带宽，先减区域与传输。若已有原生 HTML 达标，不因统一技术名义强行改写成画布。
