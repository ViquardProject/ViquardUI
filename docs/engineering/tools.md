# 本地开发与验证

[文档](../README.md) · [画廊操作](../gallery/README.md) · [组件安装](../usage.md) · [工程规范](standards.md) · [提交与合并](github.md)

## 构建与预览

在仓库根目录使用 Node.js 24.18.0 和 pnpm 10.34.5。工具版本见 [package.json](../../package.json)，开发依赖及用途见[依赖表](../../spec/dependencies.json)。

```sh
pnpm install --frozen-lockfile --ignore-scripts
pnpm build
pnpm lab
```

浏览器打开 `http://127.0.0.1:4173/`。服务只监听本机，重新构建后刷新页面即可。用 `/dock.html` 单独查看 C10。`/compare.html` 以及各个 `*-replay.html` 页面依赖 `artifacts/` 中的历史录屏，普通构建不生成这些文件。预览服务只在相应对照页存在且非空时显示入口。添加或移除录屏后刷新页面即可。

| 构建结果 | 用途 |
| --- | --- |
| [index.html](../../index.html) | 仓库中的单文件画廊，默认请求 L1。修改源文件后重新构建，提交生成结果 |
| `dist/Liquid-Glass-Components.html` | 带彩色衬底的离线组件页，默认请求 L2 |
| `dist/Liquid-Glass.html` | 直接打开玻璃演示，退出后回到离线组件页 |
| `dist/components.json` | 组件编号、名称与变体清单 |
| `dist/packages/`、`dist/base.css`、`dist/viquard.css` | ESM、声明文件、基础样式和完整样式 |
| `dist/size.json` | 原始体积与 gzip、Brotli 压缩体积 |

## 在 iPhone 上检查拖动

构建后执行 `node tools/touch-check.mjs` 生成独立的 `dist/touch.html`。在受信任的测试站点上用 Safari 打开 `touch.html?reference=1&theme=dark#C08`。从 Week 拖到 Month，停半秒后松手。再用 `#C09` 比较急停和反向。松手一秒后查看记录，确认镜片复位且临时画布已释放。用录屏对照真实边缘和文字，记录系统版本与画质档位。

检测页只在本机记录尺寸。可读的中性轨道投影另有边缘分色和中心非透明像素计数。照片本身的颜色和 WebGL 投影需要人工检查。普通画廊不加载这段检测脚本。

## 只检查文档

使用 Node.js 即可。检查器核对首页版本和下载路径、截图链接、手册目录、表格、画廊参数和锚点、组件编号、验收范围及预算。修改画廊源码时，请先重建 `index.html`。

```sh
node tools/check-plan.mjs
node --test tools/check-plan.test.mjs
```

## 完整检查

安装依赖后执行以下命令。浏览器回放需要支持 WebGL2 的环境。

```sh
pnpm exec playwright install chromium firefox webkit
pnpm verify
```

`pnpm verify` 依次检查依赖边界与预算、构建、手册、单元测试、离线安装、浏览器和压力表现。结果见 `artifacts/verification.json`。测试中途改动源码会使前后摘要不一致。

| 单独检查 | 命令与前置条件 |
| --- | --- |
| 源码与类型 | `pnpm lint`、`pnpm typecheck` |
| 单元测试与离线包 | 先构建，再运行 `pnpm test` 和 `pnpm test:consumer` |
| 三种浏览器 | 生成离线测试页后运行 `pnpm test:browser`。只测单项可用 `pnpm test:browser chromium --case=volume` |
| 界面与无障碍 | `pnpm test:visual` 额外保存截图。自动扫描使用 Chromium，键盘和读屏按[验收流程](../verification.md)复核 |
| 全部组件 | `pnpm test:desktop`、`pnpm test:mobile` 使用离线组件页。支持 `CHROMIUM_PATH` 指定浏览器，可在命令后追加 `C08 C19` 等编号 |
| 连续输入 | `pnpm test:pressure` 逐轮检查四组交互的[画质历史](../design/gesture-pressure.md) |
| 无加速诊断 | 离线安装检查后运行 `pnpm bench:local`，见[复测方法](pressure.md) |
| 发行包 | `pnpm release:pack` 生成本地制品。浏览器回放与[发布](../design/configuration.md#release)单独执行 |

## 重建演示材料

- `node tools/curve-study.mjs` 生成 `dist/Liquid-Glass-Motion-Study.html`，拖动时间轴比较拟合曲线与留出的录屏样本。
- `node tools/record-glass.mjs` 需要 Chromium 和 FFmpeg。用 `CHROMIUM` 指定可执行文件，`VQ_OUTPUT` 指定输出目录。脚本控制动画时钟，视频帧率不能用来估计设备的持续渲染速度。

## 真机取证工具

| 环境 | 推荐工具 | 读取内容和限制 |
| --- | --- | --- |
| Chromium 桌面及远程 Android | [DevTools Performance](https://developer.chrome.com/docs/devtools/performance/reference)、Layers、Rendering、User Timing | 首次按压、主线程、样式与绘制、部分呈现、长帧、图层与内存。CPU 限速用于快速筛查，不能模拟旧 GPU 或持续热降频 |
| Android 系统 | [Perfetto FrameTimeline](https://perfetto.dev/docs/data-sources/frametimeline)、系统 trace 和外部拍摄 | 设备提供数据源时对齐预期帧、实际呈现和合成器。浏览器表面无法细分到某控件时增加可见同步标记。低系统版本缺失时不得臆测 |
| iPhone、iPad 和 macOS | [Safari Timelines](https://webkit.org/web-inspector/timelines-tab/)、Instruments、系统能耗和外部拍摄 | 渲染、脚本、CPU、内存、输入到显示。远程检查与低开销计量分轮记录 |
| Windows | 浏览器 trace、WPR/WPA、[GPUView](https://learn.microsoft.com/en-us/windows-hardware/drivers/display/using-gpuview) | 对齐 CPU 排队、GPU 提交和桌面合成。只有宿主总量时不能声称精确拆出单个组件 |
| Linux 与 Firefox | Firefox Profiler、浏览器图形配置、系统跟踪和外部拍摄 | 核实软件与硬件合成、滚动和主线程是否分离。记录图形会话及驱动 |

对媒体使用 [requestVideoFrameCallback](https://developer.mozilla.org/en-US/docs/Web/API/HTMLVideoElement/requestVideoFrameCallback) 或受控来源通知。对动画使用 [requestAnimationFrame](https://developer.mozilla.org/en-US/docs/Web/API/Window/requestAnimationFrame) 的时间戳，并为后台与恢复另立测试。两者都不证明屏幕已经显示。实验环境使用手工命名的事件、局部修订和场景标识，将原始 trace 与脱敏摘要分开保存。
