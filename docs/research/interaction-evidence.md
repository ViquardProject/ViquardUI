# 从动作到渲染路径

[总览](../../README.md) · [其余开源项目](web-implementations.md) · [组件验收](../design/components.md)

[iOS 27.3 对照](../design/ios27.md)记录当前实现。本文的 iOS 26 观测保留原始版本和测量语境。

研究日为 2026-12-20。分开记录官方演示、公开网站操作、固定提交读码和本地像素测试。前三种不能说明 ViquardUI 达到某一帧率。本文不复制第三方代码，链接指向阅读时的实现。项目名和“支持所有浏览器”等宣传语都不能代替运行条件。

## 折射出现的时机

[WWDC25 的材质和交互讲解](https://developer.apple.com/videos/play/wwdc2025/219/?time=185)中，常驻玻璃随背后的画面改变光线。滑块把手等元素则在触摸时暂时抬成透明镜片。两者都需要区分三个观察量。高光沿表面移动，透射让轨道露出来，折射会改变轨道或笔画的位置和形状。单凭变亮或透出背景无法证明存在折射。[文字滚过悬浮按钮](https://developer.apple.com/videos/play/wwdc2025/219/?time=386)时还会调节阴影、色调与对比，菜单展开变厚时增强折射与散射。

### 官方特写与原生对照

[Apple 60 fps 控件特写](https://www.apple.com/newsroom/videos/2025/autoplay/06/apple-introduces-a-delightful-and-elegant-new-software-design/apple-wwdc25-liquid-glass-details/large_2x.mp4#t=9.2)里看不到手指。片中 9.20 秒的开关为实心，9.43 秒左右可见轨道端部的弧形像，9.70 秒又回到浅色。滑块在 13.05 秒为实心，13.14 秒附近开始透出轨道，约 13.23 秒时蓝色圆端清晰。分段选区在 16.25 秒已经扩张，16.40 秒至 16.50 秒，Month 和 Year 的笔画依次经过左右圆弧。16.65 秒时 Year 已经清晰，外壳尚在收拢。选区抬起与某个字发生明显变形是两件事。

为判断触点是否必须移动，另用 XCUITest 驱动只含系统控件的 UIKit 应用。iPhone 17 Pro 模拟器，iOS 26.3.1，构建号 23D8133，3 倍像素密度。依次按住 1.25 秒、慢拖、再按住 1.25 秒、松开。窗口触摸事件与录屏里的颜色标记对齐。下面的时间相对于录屏标记，受可变帧率和标记显示时机影响，不能当做真机输入延迟或 Apple 的固定动画参数。

| 控件 | 按住不移动 | 经过其他内容或停顿 | 松开 |
| --- | --- | --- | --- |
| UISlider | 白色把手从约 36 × 24 pt 抬至约 57 × 37 pt。蓝色圆端透出，曲面附近轨道变宽 | 移动结束再停留约 1.25 秒，轨道仍可见 | 约 32–133 ms 蓝线变模糊，约 167–245 ms 回到白色 |
| UISwitch | 轨道约 63 × 28 pt，按下约 40 ms 已开始抬起 | 拖向另一端仍显示原轨道颜色，停住仍透明 | 拖动松手后变色。单独一次 66.7 ms 的短点按中，释放后仍透明横移，约 278–375 ms 收拢，约 457 ms 已恢复 |
| UISegmentedControl | “周”位于镜片中央时字形基本稳定，约 35 ms 可见外壳开始变化 | 相对首次移动标记约 285–333 ms，圆弧扫过“周”“月”，笔画拉伸、折回并出现局部色散。停在“月”后边缘离开字形，镜片仍抬起 | 约 168–230 ms 接近静止外观。没有持续的上下重复文字 |

### 开关运动测量

原生录屏测量文件 `tests/fixtures/switch-motion.json` 记录了原生触摸标记、裁剪区域和采样位置。沿把手中心线区分轨道、轮廓和阴影，读数精度约为 1 点。每种动作只录制了一次。

- 按住不动，把手宽度从约 36.6 点增加到 137–168 ms 时的约 60 点，之后回到约 57 点。尺寸允许超出稳定值。透射先达到峰值，不能共用一个限幅后的进度。
- 约 67 ms 的点按中，把手中心相对轨道中心从右侧约 11 点移到左侧约 11 点。约 153 ms 时仍在右侧约 2 点，172 ms 左移过中点，回落时没有明显冲出轨道。
- 向开启方向拖动并松手后，外轨颜色逐渐转为绿色。以左侧固定点的绿通道减红通道并归一化，约 150 ms 为 46%，约 297 ms 为 86%，约 413 ms 接近稳定。
- 运动回归 `tests/spring.test.mjs` 以这些测量校准网页的按下尺寸、点按位置和开启色值。逐帧对照页的网页短点按采用 Chromium 受控时钟，约 67 ms 释放。视觉测量用于验证曲线和节奏，不测输入延迟。

### 同轨迹开关对照

另一次 XCUITest 在相同系统版本的模拟器记录快速关闭、慢拖开启和按下后很快横扫关闭。连同前述拖到右侧再停留的手势，保留 65、82、47、132 个原生画面。`artifacts/switch-replay.html` 将这 326 个采样时刻的原生截图、改动前 L1、当前 L1 或 L2 并排展示。原始触点、图像测量与重放脚本见 `artifacts/UISwitch-Trace.zip`。这些本地附件与主包分离，日常构建不重录模拟器。

- 在 Chromium 使用受控时钟，按原生触点横坐标与毫秒时间重放。按下、首个移动和释放各用屏幕标记对齐。播放速度使用原生帧的显示时间戳，静止期有约 640 ms 的录屏空隙，不填补中间帧。同一轨迹相对上一帧可有相同的网页画面。
- 停在右端的手势从第 273 帧开始移动。触点约 167 ms 后停住，原生外轮廓在约 302 ms 达到最宽，约 533 ms 最窄，外接框面积变化不到 0.6%。同一段中，上一版 L1 在 283 ms 最宽、550 ms 最窄，当前版在 302 ms 最宽、567 ms 最窄。第 273–322 帧，各组宽度相对本组首帧归一化，均方根误差从 0.572% 变为 0.588%。峰值时刻对上了，回缩最窄时刻仍晚约 34 ms。网页读数为 DOM 外框，原生读数由轮廓估算。
- 灰色轨道实际约 28 点高，抬起后镜片中央可见约 21.5 点。取原生拟合外沿内侧 1.67 点、外侧 0.5 点的带状区域，计算每像素最大与最小 RGB 通道差的 95 分位数。这 50 帧的中位数约 72，中央区域约 2。网页截图回归分别检查弧边彩色像素、中心中性和投影厚度。通道差也会受视频压缩、抗锯齿和合成影响。
- 对所有 326 帧，取各自居中的 86 × 48 点窗口，按 3 倍像素计算各通道绝对差的均值。上一版 L1 为 7.654，当前 L1 为 6.388，L2 为 6.348，通道范围为 0–255。分项与截图索引在 `artifacts/switch-motion.json`。该误差包含轮廓位置、阴影、背景和编码差异。短按横扫的斜向色边与原生仍有区别。模拟器和受控时钟不能验证设备输入延迟、帧率或功耗。

### 快速关闭、开启和短划

`artifacts/fast-switch.html` 另收录快速开启的 48 帧，连同上面的快速关闭和短划共 160 帧。只保留快速开启中未受系统弹窗影响的原片。`artifacts/fast-switch.json` 收录全部五段共 374 帧。两份回放中的快速关闭和短划是同一批画面。

比较首移至松手后 150 ms 的可见部分，共 55 帧。固定上一版的把手外框作为共同掩码。斜边色差投影为 `0.7483R + 0.2517G − B`，抵消中性灰及轨道绿本身。透射区取外缘内 3 点以深、上下 13 点以内，阴影区取中心左右各 13 点、下方 20 至 30 点。各帧等权，原始像素通道取值 0–255，值越小越接近相应原片区域。

| 对照范围 | 上一版 L1 | 当前 L1 | 当前 L2 |
| --- | ---: | ---: | ---: |
| 斜向弧边色差 | 17.905 | 15.704 | 15.689 |
| 透射区通道绝对差 | 11.117 | 9.426 | 9.371 |
| 下方阴影通道绝对差 | 1.882 | 1.444 | 1.443 |
| 仅快速开启，整圈边缘通道绝对差 | 21.519 | 20.229 | 20.007 |

快速开启的阴影绿红通道偏差仍从 0.054 增至 0.139。屏幕颜色和位置误差混在一起，这些指标无法反推材料的物理色散系数。原片没有真机手指遮挡和光照变化。

### 其余组件对照

通过 `pnpm lab` 访问 `/compare.html`。以下三组与开关共 44 段动作、2434 个原片采样时刻，每段均对齐改动前与当前网页。原片保留变帧率与重复帧。网页使用 Chromium 受控时钟，滚动由纵向手势位移驱动。这里不比较显示延迟。

- `controls-replay.html` 收录 8 段、667 帧。滑块和分段宽 300 点，底栏宽 360 点，三倍像素采样。按下、首移与松手按阶段分别对齐。`controls-motion.json` 记录轨迹、外框和未经预览压缩的逐帧差异。
- `navigation-replay.html` 收录 14 段、709 帧，包括顶栏滚动、工具栏替换、菜单、弹窗与底部面板。`navigation-report.md` 记录每一段的 UIKit 对照对象。
- `fields-replay.html` 收录 17 段、684 帧。网页以浏览器触摸事件重放。主按钮由向内压缩改为抬升，进度填充随每次推进平滑过渡。`fields-report.md` 标明组合控件的对照范围。步进器只有三个原片时刻，只能判断高亮范围。

下表是重点控件每帧的平均通道绝对差，滑块和分段排除上下各 12 个物理像素，底栏排除上 30、下 12 个物理像素。图标、字体、轨道端点和网页卡片内容都会影响结果。各组只比较自己的前后变化。

| 动作 | 原片帧号 | 上一版 L1 | 当前 L1 |
| --- | --- | ---: | ---: |
| 单滑块慢拖 | 209–314 | 6.326 | 3.505 |
| 单滑块快划 | 358–412 | 5.261 | 3.257 |
| 双端的右把手 | 458–531 | 7.915 | 6.736 |
| 分段拖动 | 576–686 | 6.951 | 4.852 |
| 分段跨项点按 | 707–750 | 7.295 | 5.084 |
| 底栏慢拖 | 790–945 | 13.140 | 6.999 |
| 底栏点按 | 969–1007 | 12.846 | 8.215 |
| 底栏跨项快拖 | 1056–1137 | 14.525 | 7.771 |

慢拖和快划保留网页输入本身的步长和命中范围。双端范围只参照单个 UISlider 的活动把手。侧栏和提示分别参照返回分类列表的侧向过渡和短浮层。日期确认、文件上传及编辑命令只比较可见触压反馈。不能从这些局部动作推断整套业务场景具有系统原生实现。

### 底部导航的局部检查

在 `/dock.html` 操作与 C10 相同的底栏。用 402 点宽的视口，栏体宽 360 点，四个命中区各宽 85 点。第 790 帧在首页静止，第 808 帧抬升，874 帧横跨两项，915 帧松手。另看第 975–980 帧的轻点和第 1090–1106 帧的跨项快划。静止时保留轮廓图标，选区只显示对应的实心变体。抬升时未选项跟着底栏向外移动，快划期间镜片短暂变窄、变高。最外侧还要观察底栏轮廓透过镜片后的内沿。

对三段共 277 个时刻，截取 3 倍图像第 64 到 226 像素行。蓝色掩码为 B − R 大于 65，覆盖所有图文的掩码为任一通道小于 158。按每帧两倍交集面积除以两个掩码面积之和计算 Dice 再取平均。原始网页、第一次加上图标投影的中间版、当前版的蓝色区域分数分别为 0.244、0.701、0.842，全部图文分别为 0.235、0.506、0.692。该指标反映位置与轮廓重合程度，不能判断整体材质是否一致。网页使用独立绘制的图标，跨项切换时个别笔画的弯曲程度与原生有差异。

### 网页验收

1. 用 C03、C04、C08 分别重放静置、按住、拖动、停住、松开、短点按与取消。不以速度阈值打开透镜。快速切换的选区越过文字时，指针可能已经抬起。值和焦点不等待动画完成。
2. 固定字形与背景，单看镜片两侧的笔画位置和色差，比较居中、越过端帽、离开后的字形。验证见 `tests/adjust.browser.mjs` 和 `tests/timing.browser.mjs`。
3. 导航选区中心的文字保持正向，边缘变化只在选区抬起时跟随文字移动。`tests/nav.browser.mjs` 在选区跨过两个标签时单独隐藏边缘层并比较像素，同时检查不存在倒影层。
4. 从“显示设置”单独打开“文字折射测试”。更改标题与卡片标题，用 `tests/lettering.browser.mjs` 对比中心和边缘像素。只有该测试额外演示按压时的局部压缩倒像。

## 观察一段动作时记录什么

| 原始材料 | 看到的变化 | 对实现的约束 |
| --- | --- | --- |
| [Apple 控件特写 9.2–14.1 秒](https://www.apple.com/newsroom/videos/2025/autoplay/06/apple-introduces-a-delightful-and-elegant-new-software-design/apple-wwdc25-liquid-glass-details/large_2x.mp4#t=9.2) | 开关由实心抬成透明镜片。滑块反向移动，蓝色轨道端点在把手内部可见。约 13 秒回到静止外观，随即再抬起 | 真值端点和手指一起动。透射、面积和影子共享进度，外壳不能把轨道整段盖白 |
| [同片 14.4–16.9 秒](https://www.apple.com/newsroom/videos/2025/autoplay/06/apple-introduces-a-delightful-and-elegant-new-software-design/apple-wwdc25-liquid-glass-details/large_2x.mp4#t=14.4) | 选区途经相邻字形，16.4 秒两侧有局部弯折，最后收在 Year | 只扭曲受控装饰副本，保留一份可访问名称和清晰的最终文字。字形无法准确对齐就停用该层 |
| [Apple Music 1.1–1.6、5–6 秒](https://www.apple.com/newsroom/videos/2025/autoplay/06/apple-introduces-a-delightful-and-elegant-new-software-design/apple-wwdc25-liquid-glass-apple-music-dynamic-tab-bars/large_2x.mp4#t=1.1) | 两排操作压成一排，播放条缩短下移，两侧保留入口，滚回时重新展开 | 同源 ID 贯穿两个布局。控制台高度独立于可滚动内容高度，避免反馈振荡 |
| [WWDC25 04:35](https://developer.apple.com/videos/play/wwdc2025/219/?time=275) · [06:26](https://developer.apple.com/videos/play/wwdc2025/219/?time=386) · [07:14](https://developer.apple.com/videos/play/wwdc2025/219/?time=434) | 工具组分合，文字经过悬浮按钮时分离加强，从按钮长出的菜单更柔、更厚 | 形状、内容切换和材质分开插值。菜单扩大后切换到可阅读的表面 |
| [WWDC25 10:31 起](https://developer.apple.com/videos/play/wwdc2025/219/?time=631) · [SwiftUI 容器 19:51](https://developer.apple.com/videos/play/wwdc2025/323/?time=1191) · [UIKit 弹层 13:55](https://developer.apple.com/videos/play/wwdc2025/284/?time=835) | 官方讲述光照、清晰度、控件和内容的层次、跨状态身份 | 在同一容器共享形状和光照。禁止递归采样其他玻璃层 |
| [WWDC26 设计更新](https://developer.apple.com/videos/play/wwdc2026/101/?time=420) · [材料指南](https://developer.apple.com/design/human-interface-guidelines/materials) | 官方强调复杂内容背后的扩散和用户对透明程度的偏好 | 以可读性为下限，允许更实的材质，保留用户覆盖 |

前四行依据官方视频抽帧和讲解，后两行依据官方讲稿和文档。这里没有 Apple 的着色器、阻尼系数或制造参数。后续各章给出的是本项目可测的起点。

## Glisse 的交互和实现分开检查

2026-12-20，在桌面内置浏览器操作显示 1.0.2 的公开文档。操作依据为控件截图与可访问树。部署版本与 Git 提交未做相等性验证。

1. [Slider](https://glisse.kelvinzhang.ca/docs/components/slider) 在 Ventura 背景下，Volume 从 40 拖到 83，左箭头到 82。松手后滑块回到实心，焦点可继续操作。只检查动作端点，没有测按住中间帧的采样精度。
2. [Segmented Control](https://glisse.kelvinzhang.ca/docs/components/segmented-control) 从 Week 拖至 Month 后，Month 选中，焦点仍在 Week。按左箭头选中 Day。再从 Day 拖至 Month，稳定后 Month 仍选中，Day 保留焦点圈，按右箭头到了 Week。这是本次环境中的可复现观察，不推断所有系统都这样。
3. 因此在单选式分段上验收“先拖再按键”。焦点若仍属于这组，释放并接受新值时将键盘起点和可聚焦项移到新值上。重新聚焦不得滚动页面。用户已移出则不得抢回。手动激活式标签页另有规则。

对照 [0kzh/glisse @ 91ea5e937](https://github.com/0kzh/glisse/tree/91ea5e93786588b57c952ba28add1a4192caecc0)，[MIT](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/LICENSE#L1-L21)。

| 检查点 | 源码事实 | 取舍 |
| --- | --- | --- |
| 键盘与指针 | [释放时触发目标 click](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/internal/segments.tsx#L283-L307)，[方向键从事件目标算索引并聚焦](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/internal/segments.tsx#L332-L345) | 该差异能解释上述观察，因果仍须在同构建验证。以一次语义提交更新焦点和选中，动画只消费结果 |
| 把手 | [轨道和填充作为层](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/slider.tsx#L57-L69)，[抬升与取消](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/slider.tsx#L167-L204)，[副本预热](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/slider.tsx#L71-L121) | 取局部几何和按压力。低端冷启不为每个实例安排多帧预演 |
| 采样 | [解析圆角层和色散分支](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/internal/optics.ts#L111-L162) 接受至多四层，色差小走单次，另一分支混合七个位置。[共享舞台裁剪后复制至局部画布](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/internal/optics.ts#L804-L858) | 窄边最多三位置，低成本档零通道分离。裁剪不消除复制和纹理上传，资源账本都要算 |
| 背景 | [在祖先内找有标记背景](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/internal/refraction.ts#L618-L628)，[跟随滤镜](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/internal/refraction.ts#L744-L766)，[预估展开范围并限制面积](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/internal/refraction.ts#L848-L898)，[浏览器判断](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/internal/refraction.ts#L455-L460) | 采用显式背景和展开上界。不按 UA 开滤镜，不在每帧搜索父树 |
| DOM 回放 | [递归收集样式和逐块测量](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/internal/drawn.ts#L625-L664) 做了每场景每帧去重 | 复杂正文中仍依赖块数。拒绝通用 DOM 摹绘，宿主只提供批准的局部材质源 |
| 时钟 | [解析运动与停止条件](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/internal/spring.ts#L35-L79)，[活跃镜片集合驱动下一帧](https://github.com/0kzh/glisse/blob/91ea5e93786588b57c952ba28add1a4192caecc0/src/internal/optics.ts#L497-L522) | 弹簧停止与绘制停止分别查。不能据此断言其所有静止场景都持续画 |

## 两种 HTML-in-Canvas 实验

### [JohnDeved/hic-liquid-glass @ 50e5a66a4](https://github.com/JohnDeved/hic-liquid-glass/tree/50e5a66a495e1c014d497e935d0d1be7f1b69be8)

[包声明 MIT](https://github.com/JohnDeved/hic-liquid-glass/blob/50e5a66a495e1c014d497e935d0d1be7f1b69be8/package.json#L1-L10)。检查的是 WebGL 分支。[选择器默认是另一条 refractive 路径](https://github.com/JohnDeved/hic-liquid-glass/blob/50e5a66a495e1c014d497e935d0d1be7f1b69be8/src/components/GlassBackend.tsx#L4-L19)，不能把下面的费用归给两个分支。

- [组件创建上下文](https://github.com/JohnDeved/hic-liquid-glass/blob/50e5a66a495e1c014d497e935d0d1be7f1b69be8/src/components/DisplacementGlass.tsx#L55-L73)。[捕获与绘制分队列](https://github.com/JohnDeved/hic-liquid-glass/blob/50e5a66a495e1c014d497e935d0d1be7f1b69be8/src/components/DisplacementGlass.tsx#L159-L229)，捕获时短暂隐藏主体以排除自身，观察 stage 的变化，最多一个在途任务。捕获失败又置脏，持续失败需有重试上限。我们要求来源图根本不包含镜片，过期结果不提交。
- [边缘高度、法线和折射](https://github.com/JohnDeved/hic-liquid-glass/blob/50e5a66a495e1c014d497e935d0d1be7f1b69be8/src/shaders/glass.frag#L124-L165) 有独立边缘衰减。[模糊和色散采样](https://github.com/JohnDeved/hic-liquid-glass/blob/50e5a66a495e1c014d497e935d0d1be7f1b69be8/src/shaders/glass.frag#L175-L213) 把色散还接到模糊半径上。半径 12 的最重分支有 25 × 25 个位置，每处源码写了 4 个取样表达式，绿色和透明度坐标相同。此为源码上界，编译器、分支与缓存影响实耗。我们的颜色分离与雾化分开，拖动中禁用这样的二维卷积。
- [拖动阈值和捕获](https://github.com/JohnDeved/hic-liquid-glass/blob/50e5a66a495e1c014d497e935d0d1be7f1b69be8/src/hooks/useSlider.ts#L57-L66) 可借鉴。阈值外还要区分主轴与页面原生滚动。

### [jeantimex/glass-effect-webgpu @ b237df16b](https://github.com/jeantimex/glass-effect-webgpu/tree/b237df16b1dba5392a6ec1df9f58e99c91be46d5)

- [渲染后无条件申请下一帧](https://github.com/jeantimex/glass-effect-webgpu/blob/b237df16b1dba5392a6ec1df9f58e99c91be46d5/src/glass/render-loop.ts#L27-L43)，[速度、阴影、高光、拉伸弹簧联动](https://github.com/jeantimex/glass-effect-webgpu/blob/b237df16b1dba5392a6ec1df9f58e99c91be46d5/src/glass/render-loop.ts#L45-L96)。适合研究材质耦合。产品中应只在物理状态或来源变化时唤醒。
- [探测、layoutsubtree 和复制方法](https://github.com/jeantimex/glass-effect-webgpu/blob/b237df16b1dba5392a6ec1df9f58e99c91be46d5/src/webgpu/html-in-canvas.ts#L17-L58) 允许仅有 2D 方法时判定总能力，复制函数另要求 GPU 方法。[模板路径和静态截图分流](https://github.com/jeantimex/glass-effect-webgpu/blob/b237df16b1dba5392a6ec1df9f58e99c91be46d5/src/webgpu/renderer.ts#L179-L207)，[渲染时更新背景并使模糊金字塔失效](https://github.com/jeantimex/glass-effect-webgpu/blob/b237df16b1dba5392a6ec1df9f58e99c91be46d5/src/webgpu/renderer.ts#L887-L912)。需分别验证具体上下文的复制路径与动态图像成本。
- [包声明 ISC](https://github.com/jeantimex/glass-effect-webgpu/blob/b237df16b1dba5392a6ec1df9f58e99c91be46d5/package.json#L11-L16)，[说明写 MIT](https://github.com/jeantimex/glass-effect-webgpu/blob/b237df16b1dba5392a6ec1df9f58e99c91be46d5/README.md#L123-L125)。不选为依赖，不移植实现。引入前另行澄清授权。

[Chrome 的稳定接口说明](https://developer.chrome.com/blog/html-in-canvas)描述的是明确加入画布的可绘制子树。试验期项目的属性和方法不可直接当作当前兼容合同。即便有此能力，任意宿主 DOM、第三方 iframe、编辑器正文仍不属于默认可采样源。

## 为什么不能只查 CSS.supports

[对照页](fixtures/offset.html)使用同一个 SVG 的 `feOffset dx="-20"`。分别给内容自身和透明覆盖层的背景使用。每组第四行为普通 CSS 背景模糊。两组色块起始分界线不同，都是静止图。原始 HTML 保留采集时的重复示例 ID，仅用于复核当次截图，不用作组件模板。

| 2026-12-20，DPR 3 | 基准 | 元素自身 | 透明覆盖层背后 | 普通模糊 |
| --- | --- | --- | --- | --- |
| [Chromium 145.0.7632.6，桌面无头](fixtures/chromium145.png) | 120 / 144 | 100 / 124 | 100 / 124 | 可见 |
| [Safari，iOS 26.3 模拟器，iPhone 17 Pro](fixtures/safari-ios26.3.png) | 120 / 144 | 100 / 124 | 120 / 144 | 可见 |

两个环境均显示语法支持。复算时取原图各行中线，Chromium 第一行 y=96，Safari 为 282，每行增 192 物理像素。x 从 540 到 929 找首个 8 位红分量大于 140 的点，除以 3 再减 130 得表中 CSS px。两张截图不是同一个高度，不要按全屏比例互减。

这只能证明这组静态偏移的差异。更复杂的位移图样例当时在模拟器未正常显示，不能给它填 0 或宣称已测出具体原因。另见 [WebKit 记录](https://bugs.webkit.org/show_bug.cgi?id=245510)。正式放行要另测真实位移、背景更新、裁剪、移动和取消，见[验证计划](../verification.md)。
