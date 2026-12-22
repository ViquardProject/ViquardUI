# Web 玻璃效果实现调研

[总览](../../README.md) · [Apple 演示、Glisse 和浏览器对照](interaction-evidence.md) · [输入和形变规范](../design/motion.md)

调研于 2026-12-20。范围包括七个公开 GitHub 仓库的指定提交和两篇作者技术说明。重点核对背景从哪里来、什么时候重算、发生拥堵时会丢失什么，以及如何验证。下文的实现细节来自固定版本的源码检查，标为“作者报告”的部分来自项目自己的说明或测试。未运行这些第三方程序，未在老电脑或手机上独立复测这些仓库的性能。以下取舍是设计建议。

## 先判断背景归谁画

| 使用场景 | 优先调研的路线 | 需要验证的限制 |
| --- | --- | --- |
| 滑块轨道、开关底色、分段文字 | [gentpan](#gentpan) 的局部内容副本和 [kube](#kube) 的预计算截面 | 非整数缩放、快速反向、字形变更时要与真实值对齐 |
| 独立按钮、透明浮层 | [rdev](#rdev) 的边缘分色与清晰前景 | 只支持模糊的引擎上不能把亮边算成折射 |
| 白板、画布、受控视频 | [liquid-glass-canvas](#canvas) 的明确来源与 [simple-liquid-glass](#simple) 的事件调度 | 重复上传同一帧、积压旧帧和纹理回收 |
| 多个按钮融成胶囊、按钮展开为菜单 | [LiquidGlassJS](#merge) 的距离场及形变 | 形状过多或相距过远时，计算量随形状数和覆盖面积增长 |
| 普通长网页上的固定导航 | [liquidGL](#liquidgl) 的快照边界与后端选择 | 背景变化和截图不同步，渲染面积可能远大于镜片 |

**建议先做局部可控场景。** 玻璃下的轨道是可直接按当前值绘制的图形，可以限制绘制区域。悬浮工具栏下的任意网页可能包含滚动列表、输入框、视频和跨域内容。对这类场景优先保证输入、形变连续和文字可读性，只有能验证背景来源与更新时才标记为动态折射。不要把整页截图设成通用后备路径。

## 固定版本和复核方式

链接中的完整 SHA 对应本次检查的源码。复核时可分别沿着输入、重绘、资源回收三个方向追踪调用。若以后引入并升级依赖，要重新确认这些结论，尤其关注同一包的不同入口。

| 源码快照 | 本文核对的对象 | 许可证记录 |
| --- | --- | --- |
| [kube/kube.io `bd091c537f`](https://github.com/kube/kube.io/tree/bd091c537fd502f2d1d4d60817e6f05626508e6b) | Vite 生成器、动态滤镜、滑块 | 根目录未见许可文件，[清单](https://github.com/kube/kube.io/blob/bd091c537fd502f2d1d4d60817e6f05626508e6b/package.json#L1-L14)亦未声明许可，限设计研究 |
| [rdev/liquid-glass-react `ac48eab18d`](https://github.com/rdev/liquid-glass-react/tree/ac48eab18d1f7f444ae30002d240cae29c863a21) | React 组件、动态位移图生成器 | [MIT](https://github.com/rdev/liquid-glass-react/blob/ac48eab18d1f7f444ae30002d240cae29c863a21/LICENSE#L1-L7) |
| [gentpan/liquidglass `d5db099ef0`](https://github.com/gentpan/liquidglass/tree/d5db099ef00828496aa2733e4f35542c05a0b1f8) | Web Components、SVG、WebGL | [MIT](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/LICENSE#L1-L10)，[演示壁纸另计](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/README.md#L127-L129) |
| [Whynotmetoo/liquid-glass-canvas `b14d0b21b6`](https://github.com/Whynotmetoo/liquid-glass-canvas/tree/b14d0b21b67102b5e70ab264d38535ab0f3d44fb) | WebGL 覆盖层 | [清单标注 MIT](https://github.com/Whynotmetoo/liquid-glass-canvas/blob/b14d0b21b67102b5e70ab264d38535ab0f3d44fb/package.json#L42-L48)，未见根目录 LICENSE |
| [naughtyduk/liquidGL `88f681ab70`](https://github.com/naughtyduk/liquidGL/tree/88f681ab7035fd55b04f63edff1841e32c4199e9) | package 下的 JS 版本 | [源码 MIT，assets 明确排除](https://github.com/naughtyduk/liquidGL/blob/88f681ab7035fd55b04f63edff1841e32c4199e9/LICENSE#L23-L33) |
| [lucaperullo/simple-liquid-glass `63e19ca447`](https://github.com/lucaperullo/simple-liquid-glass/tree/63e19ca447d2ee0748204bb3c3bff71565b491aa) | 6.0 的 /next 入口及旧入口的区别 | [MIT](https://github.com/lucaperullo/simple-liquid-glass/blob/63e19ca447d2ee0748204bb3c3bff71565b491aa/LICENSE#L1-L13) |
| [Surdeddd/liquidglassjs `d44712cd66`](https://github.com/Surdeddd/liquidglassjs/tree/d44712cd66d207488489f37bce8f5426cab79832) | WebGL2 融合、快照、形变、质量监视 | [MIT](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/LICENSE#L1-L13) |

本次没有引入依赖、复制资源或移植源码。若后续引入实现，需要逐项核对实际分发包、传递依赖、素材许可与署名要求。

<a id="kube"></a>

## 1. kube.io 的折射截面

**源码。** [一维位移表](https://github.com/kube/kube.io/blob/bd091c537fd502f2d1d4d60817e6f05626508e6b/app/data/articles/2025_10_04_liquid_glass_css_svg/lib/displacementMap.ts#L3-L52)默认沿边缘截面采 128 点，利用高度曲线的导数求法线，采用垂直入射的简化折射模型，推算光线穿过厚度后的横向偏移。[二维展开](https://github.com/kube/kube.io/blob/bd091c537fd502f2d1d4d60817e6f05626508e6b/app/data/articles/2025_10_04_liquid_glass_css_svg/lib/displacementMap.ts#L54-L136)再按 DPR 和圆角位置把结果放到边缘。

这里有两条不同的执行路径。

- [滑块](https://github.com/kube/kube.io/blob/bd091c537fd502f2d1d4d60817e6f05626508e6b/app/data/articles/2025_10_04_liquid_glass_css_svg/graphics/Slider.tsx#L1-L55)引用固定尺寸的虚拟滤镜，[Vite 插件](https://github.com/kube/kube.io/blob/bd091c537fd502f2d1d4d60817e6f05626508e6b/app/data/articles/2025_10_04_liquid_glass_css_svg/vitePlugin.ts#L333-L346)按参数缓存位移图和高光图。按压时改变折射幅度、缩放与底色透明度，[最终显示](https://github.com/kube/kube.io/blob/bd091c537fd502f2d1d4d60817e6f05626508e6b/app/data/articles/2025_10_04_liquid_glass_css_svg/graphics/Slider.tsx#L183-L198)依赖 SVG 背景滤镜。
- [动态 Filter](https://github.com/kube/kube.io/blob/bd091c537fd502f2d1d4d60817e6f05626508e6b/app/data/articles/2025_10_04_liquid_glass_css_svg/components/Filter.tsx#L64-L124)把尺寸、半径、厚度等变化传进图像计算，再经 [Canvas 编码](https://github.com/kube/kube.io/blob/bd091c537fd502f2d1d4d60817e6f05626508e6b/app/data/articles/2025_10_04_liquid_glass_css_svg/components/Filter.tsx#L13-L21)输出数据 URL。作者在[演示结论](https://github.com/kube/kube.io/blob/bd091c537fd502f2d1d4d60817e6f05626508e6b/app/data/articles/2025_10_04_liquid_glass_css_svg/article.mdx#L455-L461)中说明了形状变化的重算成本。[交互原文](https://kube.io/blog/liquid-glass-css-svg/)适合对比不同边缘截面。

**取舍。** 同一轮廓平移时，保持截面和贴图不变。按压优先修改幅度。只要宽高比或圆角确实变化，就要验证贴图的轮廓与玻璃对齐，避免把固定图任意拉伸。在老电脑上分别统计平移、变宽、圆角变化三组的位移图生成次数和编码耗时。

<a id="rdev"></a>

## 2. liquid-glass-react 的色散和指针反馈

**源码。** [滤镜图](https://github.com/rdev/liquid-glass-react/blob/ac48eab18d1f7f444ae30002d240cae29c863a21/src/index.tsx#L60-L124)对 RGB 做三路不同强度的位移、合成与蒙版处理，保留中心原图。边缘蒙版控制最终可见范围，三路计算仍在滤镜图内。[组件分层](https://github.com/rdev/liquid-glass-react/blob/ac48eab18d1f7f444ae30002d240cae29c863a21/src/index.tsx#L180-L240)在同一装饰层上组合普通 SVG filter 和 CSS 背景模糊，前景文字单独绘制，Firefox 分支禁用普通 SVG 滤镜。[作者报告](https://github.com/rdev/liquid-glass-react/blob/ac48eab18d1f7f444ae30002d240cae29c863a21/README.md#L27)指出 Safari 和 Firefox 有位移效果缺失的问题。

名为 shader 的模式使用 [Canvas 2D 逐像素生成](https://github.com/rdev/liquid-glass-react/blob/ac48eab18d1f7f444ae30002d240cae29c863a21/src/shader-utils.ts#L49-L124)，在模式或尺寸变化时运行。[内部鼠标跟踪](https://github.com/rdev/liquid-glass-react/blob/ac48eab18d1f7f444ae30002d240cae29c863a21/src/index.tsx#L297-L347)每次移动读取边界矩形并写入 React 状态，[尺寸更新](https://github.com/rdev/liquid-glass-react/blob/ac48eab18d1f7f444ae30002d240cae29c863a21/src/index.tsx#L431-L450)还监听窗口变化。是否触发强制同步布局，需用性能记录确认。

**取舍。** 前景文字、实际点击区和光学层各自独立。指针输入在一个显示帧内合并，语义值由控件负责，避免由 React 逐事件驱动镜片坐标。色散关闭时检查降档路径是否确实不执行多路采样。鼠标、触摸、键盘和中途取消应分别回放。

<a id="gentpan"></a>

## 3. gentpan 的自有内容折射

**源码。** [控制器](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/lib/liquid-glass.js#L343-L374)把 content 和 backdrop 明确分开。前者对元素自身的像素施加 SVG 滤镜，后者按引擎选择背景位移或普通模糊。这样可以把一小块已知图案放入透镜层，无需访问整页。

- [滑块](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/lib/components.js#L613-L649)使用原生 range 输入，另画正常轨道和供折射的装饰轨道。速度控制[把手横向伸长](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/lib/components.js#L687-L698)，把手、镜片、阴影共享几何。
- [分段选择器](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/lib/components.js#L708-L767)保留真按钮和方向键，装饰层另建文本副本。标签改变后需要刷新副本。对 ViquardUI，宜从同一份标签和图标数据生成两层，装饰层不复制可聚焦节点、ID、输入值或事件处理器。
- [缓存键](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/lib/liquid-glass.js#L38-L45)不含平移，尺寸、半径和光照等会改变键。[贴图缓存](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/lib/liquid-glass.js#L195-L223)和[异步切换](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/lib/liquid-glass.js#L452-L475)在新图解码前允许把已完成的图临时映射到当前矩形。[刷新逻辑](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/lib/liquid-glass.js#L490-L513)更新滤镜 ID，空变更尽量跳过。[弹簧](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/lib/liquid-glass.js#L554-L603)限制长时间步，稳定后停止，用户选择减少动态效果时直接跳到目标。

[视频与画布入口](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/lib/glass-webgl.js#L1-L16)复用同一位移图模型，在[绘制循环](https://github.com/gentpan/liquidglass/blob/d5db099ef00828496aa2733e4f35542c05a0b1f8/lib/glass-webgl.js#L105-L145)中先上传并铺满来源，再画局部镜片。对大片视频，要核对源视频比例、裁剪和像素读取权限。来源不可读时继续由浏览器播放视频，控件保留基础材质。

**工程边界。** [Aave 的作者说明](https://aave.com/design/building-glass-for-the-web)也报告了 Safari 的滤镜 ID 缓存、过大源图和局部高光裁剪问题。它们应成为回归场景，不能据此断言每个浏览器版本都需要换 ID。[WebKit 跟踪记录](https://bugs.webkit.org/show_bug.cgi?id=245510)针对的是背景 SVG 滤镜。测试时分别验证普通元素、覆盖层背景、视频三种来源。

**取舍。** 在旧机上先用小范围轨道做实验，视觉验证通过后再开放增强。若每帧变形导致连续 PNG 编码、异步解码或旧贴图被拉得过宽，改用预计算变体或局部解析绘制。任何过期任务都不能让镜片退到旧位置或影响辅助技术读出的数值。

<a id="canvas"></a>

## 4. liquid-glass-canvas 的明确画布来源

**源码。** [输入范围](https://github.com/Whynotmetoo/liquid-glass-canvas/blob/b14d0b21b67102b5e70ab264d38535ab0f3d44fb/README.md#L1-L7)限定为已有画布。[构造与质量选择](https://github.com/Whynotmetoo/liquid-glass-canvas/blob/b14d0b21b67102b5e70ab264d38535ab0f3d44fb/src/webgl/LiquidGlassRenderer.ts#L22-L77)创建独立 WebGL 覆盖层，自动模式按用户代理字符串（UA）判断高低档，分别将 DPR 上限设为 2 和 1。[帧循环](https://github.com/Whynotmetoo/liquid-glass-canvas/blob/b14d0b21b67102b5e70ab264d38535ab0f3d44fb/src/webgl/LiquidGlassRenderer.ts#L95-L155)支持手动 tick 和连续运行。注册表[先测量各个元素](https://github.com/Whynotmetoo/liquid-glass-canvas/blob/b14d0b21b67102b5e70ab264d38535ab0f3d44fb/src/core/LensRegistry.ts#L55-L79)，渲染器低档只取前 4 片并把色散置零，高档只取前 16 片。[纹理更新](https://github.com/Whynotmetoo/liquid-glass-canvas/blob/b14d0b21b67102b5e70ab264d38535ab0f3d44fb/src/webgl/TextureSource.ts#L19-L26)在有镜片的 tick 中把整个来源交给 texImage2D，[绘制](https://github.com/Whynotmetoo/liquid-glass-canvas/blob/b14d0b21b67102b5e70ab264d38535ab0f3d44fb/src/webgl/LiquidGlassPass.ts#L36-L68)按镜片分别提交。驱动最终是否发生内存复制需测量。

**取舍。** 让白板、图表或媒体显式提供源帧序号、源区域、裁剪和缩放变换。只有镜片移动时复用源纹理。源内容变化时合并同一版本上传，支持区域更新的路径只提交变化区和采样所需的外扩边缘。旧桌面核显也可能需要低档。按可见性、正在操作和焦点挑选镜片，超额时给其余控件保留清楚的基础材质，记录具体原因。

<a id="liquidgl"></a>

## 5. liquidGL 的网页快照和多后端

**源码。** [实例分组](https://github.com/naughtyduk/liquidGL/blob/88f681ab7035fd55b04f63edff1841e32c4199e9/package/liquidGL.js#L8805-L8847)依据快照目标、固定定位或粘性定位祖先以及层叠顺序复用渲染器。目标找不到时使用 body。[快照流程](https://github.com/naughtyduk/liquidGL/blob/88f681ab7035fd55b04f63edff1841e32c4199e9/package/liquidGL.js#L5715-L5812)从目标的滚动宽高计算缩放，排除镜片，使用 NaughtyDOM 异步栅格化，核对代次后上传。后端选择中，[探测不到 GPU](https://github.com/naughtyduk/liquidGL/blob/88f681ab7035fd55b04f63edff1841e32c4199e9/package/liquidGL.js#L8761-L8798)时提供 CSS 模糊，[异步初始化失败](https://github.com/naughtyduk/liquidGL/blob/88f681ab7035fd55b04f63edff1841e32c4199e9/package/liquidGL.js#L5658-L5695)则可能保留原样式。两条失败路径应分开测试。

**成本。** [默认调度](https://github.com/naughtyduk/liquidGL/blob/88f681ab7035fd55b04f63edff1841e32c4199e9/package/liquidGL.js#L22-L31)会继续请求动画帧，[滚动检查](https://github.com/naughtyduk/liquidGL/blob/88f681ab7035fd55b04f63edff1841e32c4199e9/package/liquidGL.js#L5500-L5517)也有独立循环。[渲染逻辑](https://github.com/naughtyduk/liquidGL/blob/88f681ab7035fd55b04f63edff1841e32c4199e9/package/liquidGL.js#L6087-L6174)会跳过隐藏页，按可见性和状态变化决定是否真正绘制，但在判定前已更新镜片度量。只统计 GPU 绘制次数会漏掉持续的主线程工作。[WebGL 材质](https://github.com/naughtyduk/liquidGL/blob/88f681ab7035fd55b04f63edff1841e32c4199e9/package/liquidGL.js#L3065-L3114)计算变形后的折射方向，越界时平滑退回原坐标，磨砂分支采用 16 个偏移位置，启用色散后各通道再分开取样。

**取舍。** 保留对越界、异步结果失效和资源复用的处理。禁止为了几枚按钮常驻轮询整个文档或在拖动中生成整页快照。以 1440 × 12000 个实际像素的长页为例，单张未压缩 RGBA8 需约 65.9 MiB，尚未计入解码、纹理副本和中间缓冲。这个数字只说明量级，项目本身会缩放，不能当成实测占用。

<a id="simple"></a>

## 6. simple-liquid-glass 的 Worker 和休眠

**源码。** 注意区分入口。[作者说明](https://github.com/lucaperullo/simple-liquid-glass/blob/63e19ca447d2ee0748204bb3c3bff71565b491aa/README.md#L668-L693)中 6.0 的 /next 由调用者描述场景、提供图像或视频，旧的 [React 入口](https://github.com/lucaperullo/simple-liquid-glass/blob/63e19ca447d2ee0748204bb3c3bff71565b491aa/README.md#L239-L255)仍有自己的 HTML 快照逻辑。不能把 /next 的图片基准等同于每帧采集任意 DOM。

- [线程选择](https://github.com/lucaperullo/simple-liquid-glass/blob/63e19ca447d2ee0748204bb3c3bff71565b491aa/src/next/transport.ts#L22-L106)先实测离屏 WebGL 上下文，再等 Worker 确认可调度帧，最后才转移画布。加载失败可转主线程。[该库每个 Worker 的 4 层限制](https://github.com/lucaperullo/simple-liquid-glass/blob/63e19ca447d2ee0748204bb3c3bff71565b491aa/src/next/scene.ts#L25-L31)和[超限反馈](https://github.com/lucaperullo/simple-liquid-glass/blob/63e19ca447d2ee0748204bb3c3bff71565b491aa/src/next/host.ts#L260-L289)避免新画布挤掉较早的上下文。
- [滚动采样](https://github.com/lucaperullo/simple-liquid-glass/blob/63e19ca447d2ee0748204bb3c3bff71565b491aa/src/next/pageSources.ts#L12-L45)由滚动事件启动，位置连续两次不变后停止。[视频更新](https://github.com/lucaperullo/simple-liquid-glass/blob/63e19ca447d2ee0748204bb3c3bff71565b491aa/src/next/pageSources.ts#L47-L104)优先跟随视频帧，同时最多执行一次位图复制。缺少视频帧回调时采用逐帧检查，产品中需额外验证暂停、离屏和销毁是否停止。
- [渲染器](https://github.com/lucaperullo/simple-liquid-glass/blob/63e19ca447d2ee0748204bb3c3bff71565b491aa/src/next/renderer.ts#L51-L107)依据内容变化标记、移动、显式运行或滚动决定绘制和下一次调度。堆叠模式下，一个层变化可能让同一画布上的其他层一起重绘。共享上下文与缩小重绘范围需要同时考虑。

**作者报告。** 该项目的[基准及方法](https://github.com/lucaperullo/simple-liquid-glass/blob/63e19ca447d2ee0748204bb3c3bff71565b491aa/README.md#L27-L50)在同一 Android 手机上报告 /next 的 5 片场景为 105 fps，5 片都能追随背景。48 片场景为 58 fps，但只有 22 片通过背景跟随判定。其桌面样机为 M5，标为 Safari 的一列使用 Playwright WebKit，每组只报告一个 5 秒样本。此数据说明需要同时记录画面和帧率，不能外推到十年前的核显、低端 Android 或真机 Safari。

**取舍。** Worker 是可选优化。为启动失败、运行中丢失上下文、没有离屏画布和主线程繁忙分别保留基础绘制。手势坐标和选中值不等待工作线程。检查卸载后尚未消费的帧能否释放，防止排队增长挤占低内存设备。

<a id="merge"></a>

## 7. LiquidGlassJS 的融合和跨组件切换

**源码。** [组内融合](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/packages/core/src/gl/renderer.ts#L95-L127)对同组形状的符号距离做平滑最小值运算。覆盖率和法线都由合并后的距离场决定，玻璃之间的连接处也会改变光线方向。[组装绘制区域](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/packages/core/src/backends/webgl-overlay.ts#L399-L431)时使用组成员的外接矩形。着色器[最多容纳 8 个形状](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/packages/core/src/gl/renderer.ts#L65-L76)，[上游说明](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/README.md#L227-L230)明确提到额外成员没有该层折射与融合。

**计算量。** 对[着色器](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/packages/core/src/gl/renderer.ts#L129-L200)按源码表达式计数，内部像素在求覆盖率和中心差分时共查询距离场 5 次，满组共需最多 5 × 8 = 40 次单形状距离计算。多点模糊路径每次采样函数调用含 5 个纹理查询，三路色散时为 15 个，开启额外磨砂还可能再加 5 个。实际 GPU 指令、缓存命中和耗时取决于编译及设备，不能直接换算帧率。

**背景和调度。** [覆盖层](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/packages/core/src/backends/webgl-overlay.ts#L270-L363)使用 html-to-image 序列化页面，取目标带状区域生成纹理，多个远隔的镜片可能扩大到整页。[共享调度器](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/packages/core/src/runtime/scheduler.ts#L26-L57)能停止排帧，但[覆盖层自己的逻辑](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/packages/core/src/backends/webgl-overlay.ts#L193-L228)在存在融合、固定或粘性定位等对象时仍可能逐帧测量边界。核查休眠必须包括每个后端。[切换实现](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/packages/core/src/fx/morph.ts#L16-L90)读取来源和目标矩形，四个弹簧连续更新目标的位置和大小。

[质量监视器](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/packages/core/src/quality/profile.ts#L61-L102)在连续三个窗口的帧率中位数低于 45 fps 时触发降档。中位数适合识别持续过载，但可能掩盖单次明显停顿。这些数字属于上游代码，不能代替本库的交互长帧检查。

**取舍。** 只允许同一视觉组内的相邻对象融合，按交叠或即将交叠的局部分组，远隔时独立绘制。对两点之间的平移不必计算整段外接矩形。菜单反向关闭时从当前轮廓、速度和材质继续，真实菜单不跟随装饰层逐帧重排。若快速改变焦点、滚动、调整窗口或移除源按钮，只允许最新转换决定最终可见性和焦点。

## 复测清单

下列场景用于分辨方案差异。比较时固定设备、浏览器版本、视口、DPR、背景、交互轨迹和可见控件数。在同一台机器上先录基础材质，再逐项加入效果。

| 场景 | 操作 | 记录与判定 |
| --- | --- | --- |
| 真实位移 | 用黑白窄线、彩条和蓝色轨道，分别移动背景、移动镜片、反向拖动 | 比较镜外参考位置、镜内边缘位移、中心读数和 RGB 边缘差。只变模糊或固定彩边不算折射 |
| 动态内容 | 拖动中换标签、放大字号、切换语言或更新媒体帧 | 比对装饰层与语义层位置、背景帧序号和过期帧数，确认不会出现双重点击区或重复读屏 |
| 超额与抢占 | 先注册离屏面板，再同时显示 5、9、17 个镜片，操作最后一项 | 对照期望折射数、实际追随数和每次降档原因，检查活动项与键盘焦点有无消失 |
| 融合与中断 | 按钮靠近、融合、分离，菜单展开至中途反向关闭，滚动并移除源按钮 | 检查连接处高光、形变速度、目标落点、可点击状态、焦点与关闭后残影 |
| 成本隔离 | 源静止只移镜片，镜片静止只改源，二者全静止，最后隐藏页面并卸载 | 分别计数 RAF、几何读取、位移图生成、字节上传、绘制与待释放纹理。空闲时检查独立轮询 |
| 弱机与故障 | 禁用加速、无 SVG 背景位移、Worker 不可用、恢复上下文、切换减少动态效果 | 记录输入到首个正确画面的延迟、长帧、连续漏帧、内存峰值以及恢复时的材质跳变。保留真实输入与可读前景 |

建议在同一条记录里列出“可见组件数、按产品设计应有折射的组件数、实际跟随背景的组件数、基础材质数、失败原因”。分母按测试前约定的场景确定，不能在降档后缩小分母。关闭折射换得的流畅度单独呈现。帧间隔、GPU 工作、输入响应和静态截图分开采集，避免截图本身扰动帧率。
