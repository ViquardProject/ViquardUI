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

<a id="tab-motion"></a>
### 标签移动时如何保持字形和位置连续

这次修订对照了 WWDC 讲稿、HIG 静态示例与上文记录的原生动作。Apple 官网在验证环境内无法直连，讲稿和指南通过公开存档 `guitaripod/wwdc-sessions@2d42d92` 与 `ApexMene/apple-hig@ac9dcc2` 查阅。下表给出原始出处，便于复核。本次没有重新录制 UIKit。

| 公开资料 | 对网页实现的影响 |
| --- | --- |
| [Meet Liquid Glass 03:15–04:01](https://developer.apple.com/videos/play/wwdc2025/219/?time=195)、[UIKit 17:43](https://developer.apple.com/videos/play/wwdc2025/284/?time=1063) | 控件在操作时临时抬起。C08 是互斥选值，C09 借用分段外观切换面板。静置时两者都保留清晰的选中底色。 |
| [Meet Liquid Glass 12:33–13:19](https://developer.apple.com/videos/play/wwdc2025/219/?time=753)、[Tab bars](https://developer.apple.com/design/human-interface-guidelines/tab-bars) | C10 属于导航层。滚动列表的局部折射放在栏体后方，前景只保留一枚活动选区，控制文字和图标不被背景笔画盖住。 |
| [Motion](https://developer.apple.com/design/human-interface-guidelines/motion)、[Animate with springs 05:22](https://developer.apple.com/videos/play/wwdc2023/10158/?time=322) | 频繁切换应能中途接管。拖动时用较快的跟随弹簧，点按和键盘切换的抬升低于持续按住。改目标时沿用位置与速度。 |
| [辅助功能 17:54](https://developer.apple.com/videos/play/wwdc2025/219/?time=1074) | 降低动态效果时关掉弹性和图像取样。降低透明度或增强对比度时保留实底选区。 |

#### 原生录屏与网页模型的对齐

逐帧检查了公开问题中的 [iOS 27 模拟器三项底栏](https://github.com/software-mansion/react-native-screens/issues/4702) 和 [iOS 26 两项底栏](https://github.com/callstack/react-native-bottom-tabs/issues/430)。这些素材由第三方录制。三项底栏按视频画面时间戳取帧，以 4.108333 s 的最后静帧为起点。中心从约 345 px 移至 603 px，槽距约 258 px。沿水平中线估计选区外缘，排除阴影。静止时的宽高约为 282 × 162 px。下表按槽距归一化位置和宽度，按静止高度归一化高度。每格为原生 / 网页，网页列用 [step](../../packages/core/nav-motion.ts) 在相邻时刻之间推进，未计整体栏体外扩。

| 视频时间 | 经过 | 位置 | 宽度 | 高度 |
| --- | ---: | ---: | ---: | ---: |
| 4.191667 s | 83 ms | 0.496 / 0.508 | 1.380 / 1.436 | 1.086 / 1.076 |
| 4.240000 s | 132 ms | 0.791 / 0.778 | 1.465 / 1.464 | 1.086 / 1.086 |
| 4.323333 s | 215 ms | 0.977 / 0.968 | 1.395 / 1.373 | 1.160 / 1.124 |

一格切换先增宽，接近落点才达到最大高度。三项样本中，取每格蓝通道比红通道高 65 以上的像素数，超过最显著一格的 5% 视为着色。六次相邻切换中，新旧图标同时局部着色持续约 58–112 ms。两项录屏在 2.25–2.28 s 也能看到两边同时着色。因而让一枚移动的镜片决定着色范围。不同项的图标宽度和实心变体会改变这个时间窗口。

[跨三格的原生画面](https://github.com/expo/expo/issues/42364)在 11.22–11.78 s 可见较高较窄的轮廓。该样本存在标签布局问题，只用于辨认形态。[分段控件演示](https://raw.githubusercontent.com/berkaycatak/adaptive_platform_ui/2a562302ce9557cb7a2207c7052c006f8cfd4243/img/segmented_control.gif)使用 [UISegmentedControl](https://raw.githubusercontent.com/berkaycatak/adaptive_platform_ui/2a562302ce9557cb7a2207c7052c006f8cfd4243/ios/adaptive_platform_ui/Sources/adaptive_platform_ui/iOS26SegmentedControlView.swift)。约 0.93 s 左弧扫过 One 的末笔，1.00 s 中央 Two 已清晰，1.53 s 两侧同时弯折。GIF 约 15 Hz，不能据此确定弹簧参数。公开录屏没有同步的手指事件，不能用来估算触摸延迟或快速反向的原生速度。

**位置与提交。** [手势](../../packages/components/nav/nav-gesture.ts)按未变形的按钮宽度换算坐标。连续改目标保留速度，抓住在途镜片时按上次绘制的实际位置接管，包括端点回弹和栏体外扩。偏心抓取在移动一格内逐渐释放偏移。拖动途中只预览，松手按实际落点提交一次。取消、失焦和禁用恢复已提交项。C09 的方向键移动焦点，Enter 和空格确认。C10 在按下时允许预览，切换路由仍等到激活。内容在原位淡入，反向时取消旧动画。重新抓取时保留上一帧的抬升、伸缩及其变化速度。边缘拉力已经改变轮廓、中心还没越界时，剩余形变转入形状弹簧。松手以制动前的速度和剩余距离共同决定收缩幅度，避免快速跨格临近落点时突然再次变宽。

**轮廓与字形。** [原字遮罩](../../packages/components/nav/nav-lens.css)扣除选区中央直段与两端圆弧。C10 还反向抵消底栏张开对遮罩的缩放。镜片使用同一份 DOM 字稿和矢量图标。[位移图](../../packages/components/nav/nav-dock.ts)按可见尺寸计算胶囊法线，C09 和 C10 分别在距边缘 8 和 11 CSS px 内弯折笔画，上下边缘与两端连续。用抬起和横移时的代表性宽高比修正弧边法线，避免每帧重新生成图像。中央字形保持锐利，弧边逐渐失焦。变换后再按轮廓裁切。无法生成位移图时保留 CSS 呈现。装饰层不接收事件，也不进入可访问树。

**逐帧画面。** 第 88 至 90 帧可以看到房子和星形的轮廓穿过两端。底栏保持内外图标的路径一致，只在抬起与落下时混入实心变体。选区亮度的回落慢于外壳收缩。取样本中没有笔画的 7×7 像素，约 332 ms 时的红通道从峰值 255 回落到 245，静置为 235。相应的浅色网页在 336 ms 约为 244，峰值约 253，静置为 233。素材、背景和编码不同，只比较亮度增量消退的节奏。

**跨引擎复核。** WebKitGTK 中，省略 `feImage` 的局部原点与尺寸会让两侧弯折明显不对称。固定半格抬升后，单独把位移量归零，再恢复原值。在距轮廓内缘超过半个 CSS 像素的范围内，以任一 RGB 通道相差超过 10 为阈值，记录左右半边的变化像素。以下是浅色画廊、1340×930 视口、2 倍像素密度的一次实测。各引擎落点有不到一格像素的量化差异。这个检查使用受控动画时钟和真实指针事件，不能推算帧率。

| 引擎 | C09 左 / 右 | C10 左 / 右 | 恢复后残差像素 |
| --- | ---: | ---: | ---: |
| WebKitGTK 2.52.6 | 331 / 245 | 1140 / 1087 | 0 |
| Firefox ESR 153.5.1 | 296 / 270 | 1242 / 1045 | 0 |
| Chromium 156 | 285 / 284 | 1070 / 1265 | 0 |

WebKitGTK 属于 Linux 上的 WebKit 移植版。Safari 仍需在 Apple 平台复核合成、输入和刷新节奏。现有原生视频能对照相邻切换、跨格时的轮廓和弧边笔画。反向点按、拖动和重抓采用相同的网页输入轨迹逐帧复测。

**连续反向。** 从第一项开始，每隔 80 ms 依次点击第 4、1、4、2 项。以 Chromium 的 C10 为例，160 ms 时镜片由上轮的 92.9 × 61.3 收到 81.4 × 66.6 CSS px。384 ms 时由 98.5 × 58.6 变为 82.7 × 65.9。此时上轮画面里第三项图标左下方的蓝色笔画已消失，第二项心形左侧与“喜”字下缘仍沿弧边弯折。464 ms 时轮廓舒展至 84.5 × 64.9，624 ms 收到 77.9 × 54.6，768 ms 回到 77.3 × 54。位置相同的帧也可能有不同的形状。改选时按剩余速度保留跨格运动的形变，再由独立弹簧回落。

每个引擎另取 38 个快速改选中的画面，仅将位移强度归零，与原图逐像素比较。384 ms 时，Chromium、Firefox 和 WebKitGTK 的左右半边分别有 642 / 97、676 / 89 和 667 / 85 个像素超过上表阈值。所有对照中，距边缘超过 13 CSS px 的区域均为 0。半格样本恢复位移后，三个引擎在内缘超过 0.5 CSS px 的区域均无残差。WebKitGTK 整张裁图另有 8 个变化点，分布在边界内 0.4 至外侧 3.1 CSS px 之间。以上使用受控动画时间。原生录像缺少与网页同轨迹的触点和时间戳，不能由此推导原生的反向响应时间。

**落稳时的像素取整。** 在 Chromium 上，快速反向后 720 和 768 ms 两帧的镜片中心仅差约 0.07 CSS px，第三项图标的笔画却突然偏移约 1 CSS px。中途接手再释放时，816 和 864 ms 也有相同现象。在原图文和镜片内图文各自的容器启用绘制隔离后，四个图标墨迹重心沿任一轴的最大位移从 1.005 和 1.002 CSS px 分别降到 0.034 和 0.019。这里比较的是隔离前后的网页截图。浏览器回归中的 [landingInk](../../tests/nav-optics.mjs) 另检查极小抬升与静置两个状态的真实笔画，防止外框位置正确时遗漏末帧跳动。

**数值复核。** 下表比较仓库 `0e1b643` 与本次网页曲线。用 [step](../../packages/core/nav-motion.ts) 从零速度和零抬升开始，直接指定最后一项，每步 1000/60 ms，按 [CSS 共用几何](../../packages/tokens/geometry.ts) 限幅后读数。面积指每一帧外接矩形宽高之积除以静止面积。停表时间包括幅度很小的尾段。这里没有测量设备渲染帧率、触控时延或 Apple 内部阻尼。

| 动作 | 原峰值 | 修订后峰值 | 原停表时间 | 修订后停表时间 |
| --- | ---: | ---: | ---: | ---: |
| 标签页 C09 从第 1 到第 3 项，比较面积 | 1.82 倍 | 1.34 倍 | 550 ms | 500 ms |
| 底栏 C10 从第 1 到第 4 项，静止高 54 CSS px | 84.8 px | 66.9 px | 717 ms | 583 ms |

执行 `pnpm build` 后运行 `node --test tests/nav.test.mjs` 检查 30、60、90、120、144 Hz 与长帧。浏览器用例 `nav` 另测跨项反向、重抓、遮罩和 RTL，`mobile` 检查触摸取消，`adjust` 检查分段改目标时的连续性。

### 网页验收

1. 用 C03、C04、C08 分别重放静置、按住、拖动、停住、松开、短点按与取消。不以速度阈值打开透镜。快速切换的选区越过文字时，指针可能已经抬起。值和焦点不等待动画完成。
2. 固定字形与背景，单看镜片两侧的笔画位置和色差，比较居中、越过端帽、离开后的字形。验证见 `tests/adjust.browser.mjs` 和 `tests/timing.browser.mjs`。
3. 导航选区中心的文字保持正向，边缘变化只在选区抬起时跟随文字移动。`tests/nav.browser.mjs` 在选区跨过两个标签时单独隐藏边缘层并比较像素，同时检查不存在倒影层。[光学像素测试](../../tests/nav-optics.mjs)另外保留高光，分别归零位移、关闭滤镜和隐藏镜内字稿，验证两端有笔画移入和移出、中心笔画保持清晰，取消后恢复原图。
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
