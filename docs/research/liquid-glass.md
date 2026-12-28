# Liquid Glass 的光路与交互

这次在 ViquardUI 里重做了玻璃的取样方式。看镜片移过字母时的弧边，再看它靠近一条尚未进入镜片的彩线时发生什么。前一个动作能看见透射光路折回，后一个动作可以单独验证环境反射。两者在静帧里很容易混淆。

## 先看四个现象

| 操作 | 观察位置 | 这次的实现 |
| --- | --- | --- |
| 拖动通透圆镜越过字母 G | 中央字形与最外侧笔画 | 校准 DOM 与画布的字形基线。透射由同一曲面计算，边缘保留一次自然折回，去掉额外的倒字层 |
| 切到「标尺」，停在红线左边 | 圆镜右边缘 | 朝向底图的反射光线可以命中轮廓外的红线。拖远以后，反射随入射角和落点改变 |
| 在「海岸」背景上来回切换「标准」和「通透」 | 细浪、白字与玻璃外沿 | 标准材质降低核心区域的高频细节，保留环境色和边缘变化。通透材质保留更多纹理 |
| 在「融合」里拖动波形，慢慢靠近省略号 | 两个按钮之间的连接处 | 共享轮廓、法线与背板。两个圆头合为一块，分开后仍保留各自的点击区域 |

### 判断依据

三组研究分别核对 Apple 设计讲座与文档、公开实现与测量、光学模型与曲面连续性。下文保留资料出处、时间点、公式和实验条件。开发者网站在本次环境中直接访问受限，Apple 材料通过公开的讲座字幕、文档镜像和 HIG 图像存档查阅。提供原站链接供回查。

Apple 公开说明了玻璃会折射和反射环境，采样区域可超出自身边界，材质会随内容和操作变化。详见 [WWDC25 · Meet Liquid Glass](https://developer.apple.com/videos/play/wwdc2025/219/) 与 [Build a SwiftUI app with the new design](https://developer.apple.com/videos/play/wwdc2025/323/?time=1200)。这为检查行为提供了依据。公开资料未提供 Apple 私有渲染器的完整着色器或光学参数。本文使用的剖面、折射率、色散、光源位置、模糊半径和动画调校都属于本项目。

### 镜外反射的单变量实验

在 1360 × 930 的 Chromium 视口中，设备像素比取 1，保持镜片、光源和文字开关不变。以镜片圆心为原点，半径为 r，底图先铺满深灰。第二次只把 x 介于 1.12r 和 2r、y 介于 −0.7r 和 0.7r 之间的矩形换成红色。两次底图在镜片正下方逐像素相同。测试直接比较浏览器合成后的两张 PNG。

| 检查项 | 实测 | 能说明什么 |
| --- | ---: | --- |
| 右缘红通道增量大于 14 的像素数 | 1,117 | 右侧外部色块确实改变了玻璃内的颜色 |
| 右缘红通道增量峰值 | 108 / 255 | 变化足够明显，超过位深量化误差 |
| 中央 0.82r 内以及整个左半边的红通道最大绝对差值 | 0 | 本次外部信号没有污染中央或对侧 |
| 对话工具 C37 受控背景中的外部红光，L1 / L2 | 34 / 36 像素 | 小尺寸融合组件也有反应，两档的非目标泄漏指标都为零 |

右缘统计范围为 0.91r 到 0.996r 且 x > 0.7r。单变量实验验证了光源位置和输出的关联。光线的方向及权重另通过代码和数值实验核对。只凭像素差无法证明与 Apple 真机相同。对应测试为 `tests/liquid-glass.browser.mjs` 和 `tests/fusion-optics.browser.mjs`。

### 最终圆镜与研究剖面的差异

最初试验解决了重影，继续观察直线经过浅拱和弧边的交界处时，还能看到曲率突变。交付版对斜率进行平滑，再积分求高度，保证法线和光程来自同一个表面。令 ρ 为归一化显示半径，L 为从静置 0 到按下 1 的抬升进度。未发生拖动形变时，代码采用以下表达式。

```text
u = max(0, 5(ρ − 0.8))                 0 ≤ ρ ≤ 1
z = sqrt(1 − 0.91u²)
t = max(0, 1 − (1 − z)/0.028)
s = 0.09ρ + 1.60(u/z)(1 − t²)
h/r = 0.74 + 0.11L − 0.045ρ² − (0.32/0.91)[1 − z − (0.028/3)(1 − t³)]
```

每种抬升状态取 10,001 个等距样本。原版按下时有两处反向，分别在 0.8233r 和 0.9593r 附近。新版五种抬升状态都只有一处。表中的反射落点指向底图的几何交点，仍须满足有效视野和滤波条件。

| 抬升 | 透射折返点 | 最外沿透射落点 | 0.98r 处的透射落点 | 0.98r 处的反射落点 |
| ---: | ---: | ---: | ---: | ---: |
| 0% | 0.8153r | 0.6435r | 0.6550r | 1.3944r |
| 25% | 0.8150r | 0.6219r | 0.6381r | 1.4160r |
| 50% | 0.8147r | 0.6002r | 0.6212r | 1.4376r |
| 75% | 0.8144r | 0.5785r | 0.6043r | 1.4591r |
| 100% | 0.8141r | 0.5568r | 0.5874r | 1.4807r |

绿色通道采用等效折射率 1.49。红、蓝通道分别减去和加上 `(0.003 + 0.008L) × min(1, 108/r)`，r 以 CSS 像素计。色散随半径受限。WebGL2 在纹理插值之前解码 sRGB，并在线性光空间依据非偏振菲涅耳反射率合成颜色。光线接近平行或超出底图时，渲染器逐渐切换到模拟环境光，避免把边界像素拖成一条直线。按压位置、抬升和滚动影响光照。拉伸时用形变矩阵的逆转置修正法线。

### 各处分别使用了什么

| 代码位置 | 适用范围与限制 |
| --- | --- |
| `packages/glass/shader.ts`、`packages/core/optics.ts` | 圆镜 L2 做逐像素的曲面光线求交。滑块和开关按各自的轨道几何处理，光程和颜色来源有所不同 |
| `apps/lab/curve.ts`、`reader.ts`、`lettering.ts` | L1 从同一模型预计算折射与反射两张位移图。镜片拖到卡片上时，受限的文字投影只包含获准且相交的画廊片段，排除口令、输入值、文件名、活动媒体和编辑内容 |
| `apps/lab/photo-rays.ts` | 相册工具栏分别拟合直边和端帽。对公开模拟器九组分箱数据的样本内均方根误差为 0.163 pt 和 0.104 pt。该数字只描述这两条曲线对已有数据的拟合 |
| `apps/lab/setting-rim.ts` | 在导航、设置浮层等受控局部来源上分开计算向内的折射和向外的反射，额外取样范围限制为 16 像素 |
| `packages/components/nav/nav-union-glass.ts` | 两个按钮共用连续隐式曲面的法线。融合采用局部画布，按尺寸和像素预算选择密度，不读取全页 |
| `apps/lab/showcase.ts`、`apps/lab/plates.ts` | 全屏演示使用相同的镜片和融合组件。四个背景可以替换，文字可以开关，允许用键盘和触屏操作 |

### 环境与复查

画廊默认使用 L1。打开 Liquid Glass 专页时请求 L2，退出后恢复原来的画廊显示。L2 的圆镜与调节控件共用一个 WebGL2 上下文。图像纹理为 1536 × 800，分成 20 条，每个动画帧最多上传 240 KiB。只有整次修订可用后才切换。纹理包含六级分辨率。质量策略会随负载、WebGL2 能力和系统辅助偏好降档。L1 使用预计算的位移图，L0 保留基本操作。标准材质的完整动态散射依赖 L2。

运行 `pnpm build` 后可直接打开 `dist/Liquid-Glass.html`，也可运行 `pnpm lab` 并访问 `/?specimen=glass`。数值回归位于 `tests/liquid-optics.test.mjs` 和 `tests/setting-rim.test.mjs`。研究包里的 `research/reproduce/final.mjs` 读取已构建的代码，导出最终光路和拟合误差。后文试验剖面的 Python 脚本保留初始实验参数。

成片由 Playwright 在 Chromium 中发送指针事件，逐帧采集浏览器合成结果并编码。脚本控制动画时钟，静止段会复用相同画面。60 帧每秒是成片播放速率。运行测试的云端 Linux 使用软件图形环境，此处没有 iPhone、Mac 或 Safari 真机的帧率或逐像素一致性结论。

**复现边界。** 这是 ViquardUI 的屏幕空间模型。它可以从提供的图像、重新排版的标题、明确提供的轨道和局部画廊内容取色。射向浏览者的光线由模拟光源补足。没有摄像头环境、系统合成器、真实场景深度、多次内反射或任意网页的实时采样。Apple 系统材质还包含原生的内容适配和交互行为。以下三篇研究列出可查证的材料和设计取舍。

## 一 · Apple 公开的材料与交互行为

**检查折射时看背景的线条，检查反射时看玻璃外的颜色，检查高光时看局部的亮峰。** 三者可以独立验证。照片工具栏应保留背景的色彩和明暗变化，滑块需要在接触时露出精确的值，文字菜单则应抑制后面的细密笔画。给这三种场景套用同一层高透明玻璃，很容易同时丢掉控件的手感和文字的可读性。

本文核对了 WWDC25 的五场讲座、WWDC26 的四场讲座、Apple 设计指南与开发文档，并在九张 HIG 参考图上检查了静止状态和边缘表现。讲座使用公开的英文字幕镜像，文档与原图使用公开存档。文末列出读取方式和限制。下方的时间标记链接到 Apple 对应讲座。验收建议是针对 ViquardUI 设计的实验，和 Apple 公开说明分开列出。

### 1. 从表面到背景

[Meet Liquid Glass，00:38](https://developer.apple.com/videos/play/wwdc2025/219/?time=38) 把这种材料称作数字超材料。它借用了物理玻璃的光学线索，也会根据交互、所在层级和信息密度主动改变外观。用物理公式计算光线方向只解决其中一部分。

| 观察对象 | Apple 公开说明 | 网页如何验证 |
| --- | --- | --- |
| 透射和折射 | [01:55–03:06](https://developer.apple.com/videos/play/wwdc2025/219/?time=115) 通过弯折和集中光线产生透镜感。显现和消失时，折弯强度逐渐变化。 | 在镜片下移动黑白标尺。记下玻璃内外同一条线的位置。整体变亮只能说明混色，线条坐标变化才能证明折射。松手时检查位移是否连续减弱。 |
| 反射和环境色 | [08:01–08:26](https://developer.apple.com/videos/play/wwdc2025/219/?time=481) 相邻内容的颜色可以溢入侧栏表面，影响投影。[SwiftUI，20:00–20:29](https://developer.apple.com/videos/play/wwdc2025/323/?time=1200) 说明采样范围超过玻璃本身。 | 固定镜片和其下方底图，只平移轮廓外的一枚色块。若模型能采样该处，观察窄边是否有位置对应的颜色变化。再关闭反射通道做对照，排除模糊外溢。 |
| 镜面高光 | [11:04–11:32](https://developer.apple.com/videos/play/wwdc2025/219/?time=664) 光源与表面几何一同决定高光的位置。特定交互会改变光源位置，部分场景还会响应设备运动。 | 固定底图，改变光源方向。亮峰应沿弧边移动，胶囊的上下直边和左右圆端应连贯，中心不应出现整片扫过的白光。指针控制可模拟光源移动，无法等同于设备姿态传感器。 |
| 阴影和亮度 | [06:21–06:55](https://developer.apple.com/videos/play/wwdc2025/219/?time=381)、[11:38–11:58](https://developer.apple.com/videos/play/wwdc2025/219/?time=698) 字迹经过时投影增强，纯亮色背景上减弱。材料还会调整色调和动态范围。 | 在同一位置滚过纯色、密集文字和深色照片，比较轮廓外阴影及符号对比度，观察是否出现闪烁。 |
| 按下与抬起 | [03:38–04:28](https://developer.apple.com/videos/play/wwdc2025/219/?time=218)、[12:05–12:20](https://developer.apple.com/videos/play/wwdc2025/219/?time=725) 按下时局部起光并扩散，材料随动作变形。有些控件仅在操作期间抬成透明镜片。 | 指针按住滑块不动，随后慢拖、停住、反向、松开。透明度应能独立于速度变化，停止时仍应看得到轨道端点。 |
| 菜单与厚度 | [05:05–05:20](https://developer.apple.com/videos/play/wwdc2025/219/?time=305)、[07:02–07:25](https://developer.apple.com/videos/play/wwdc2025/219/?time=422) 菜单从按钮所在位置展开。尺寸增大时，折射、投影和散射一起变化。 | 对比按钮、过渡中间帧、菜单。扩大后边缘可以更有厚度，中央应压住下层笔画。菜单本身的字形始终锐利。 |

### 2. 应该透出多少内容

[HIG · Materials](https://developer.apple.com/design/human-interface-guidelines/materials#Liquid-Glass) 与 [Meet Liquid Glass，13:04–15:08](https://developer.apple.com/videos/play/wwdc2025/219/?time=784) 把玻璃放在悬浮的导航与操作层。普通列表、照片和正文为其提供内容。滑块和开关的临时镜片是特例。

- **Regular** 用于多数控件和有较多文字的浮层。背景会模糊，亮度会随环境调整。小工具栏与符号可一起切换明暗，菜单、侧栏等大面积区域应稳定。[15:16–15:51](https://developer.apple.com/videos/play/wwdc2025/219/?time=916) 明确说明了这一区别。
- **Clear** 适用于媒体上方的小型控件，前景符号要醒目。它保留更多图像细节，不能指望 Regular 的自适应行为来维持对比度。亮图可以在玻璃下局部压暗。HIG 建议考虑 35% 黑色遮罩，[SwiftUI 示例](https://developer.apple.com/documentation/swiftui/glass/clear) 使用 30%。深图或带有压暗处理的播放器可省略。两者都没有规定一个通用透明度。
- **着色** 会随背景亮度调整色相、亮度和饱和度。[16:08–17:45](https://developer.apple.com/videos/play/wwdc2025/219/?time=968) 与 [HIG · Color](https://developer.apple.com/design/human-interface-guidelines/color#Liquid-Glass-color) 建议给少数主要操作上色。用户选择的整体玻璃浓度、控件强调色和 Regular／Clear 的用途是三个不同维度。
- **辅助功能** 分别检查降低透明度、增强对比度、减少动态效果。透明度降低时遮挡更多背景，增强对比度时轮廓和前景更清楚，减少动态效果时取消弹性并弱化动态响应。见 [18:06–18:48](https://developer.apple.com/videos/play/wwdc2025/219/?time=1086)。

#### 设计版本的差异

[WWDC26 主题演讲，07:20–07:57](https://developer.apple.com/videos/play/wwdc2026/101/?time=440) 和 [Platforms State of the Union，22:43–23:20](https://developer.apple.com/videos/play/wwdc2026/102/?time=1363) 说明 27 代系统进一步扩散复杂背景，增加暗边和更亮的镜面高光，并允许用户调整玻璃浓度。两代的共同点是把内容和操作层分清。对标时需写明外观、浓度与平台。

滚动边缘也有版本差异。[WWDC25 设计讲座，11:02–12:12](https://developer.apple.com/videos/play/wwdc2025/356/?time=662) 讨论柔和与较强的分离效果。[WWDC26 UIKit，11:50–12:21](https://developer.apple.com/videos/play/wwdc2026/278/?time=710) 指出自动样式在新版有独立表现。[WWDC26 AppKit，14:31–15:27](https://developer.apple.com/videos/play/wwdc2026/289/?time=871) 说明含悬浮文字的标题栏采用更清楚的边界，点击时的轻微弹动适合交互控件。

### 3. 参考图里的亮边究竟有多亮

以下是对 [HIG Materials 图文存档](https://github.com/ApexMene/apple-hig/blob/ac9dcc290a387c58f013707cdd889bedea816b84/foundations/materials.md) 中三张 466 × 466 PNG 的独立测量。按像素索引 0 到 465 计算，取圆心 (232.5, 232.5)，可见半径约 157 个图像像素。每个方向取正负 8° 的扇区，按一像素宽的同心环分箱。表内是各箱的中值，按下式转换并取整。

```text
Y′ = 0.2126 R′ + 0.7152 G′ + 0.0722 B′
```

使用图像原始 RGB 码值，范围 0–255。数值用于比较同图内的局部轮廓，不能换算成屏幕尼特或 HDR 峰值。半径列表示该值至下一整数之间的半开区间。

| 参考图与方向 | r = 140 | r = 150 | r = 154 | r = 155 | r = 156 | r = 157 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| [深底 Regular](https://github.com/ApexMene/apple-hig/blob/ac9dcc290a387c58f013707cdd889bedea816b84/assets/images/materials-ios-liquid-glass-over-dark%402x.png) 上 | 27 | 38 | 65 | 114 | 134 | 9 |
| 同图右侧 | 28 | 29 | 37 | 50 | 74 | 36 |
| 同图下方 | 27 | 38 | 65 | 91 | 109 | 20 |
| [浅底 Regular](https://github.com/ApexMene/apple-hig/blob/ac9dcc290a387c58f013707cdd889bedea816b84/assets/images/materials-ios-liquid-glass-over-light%402x.png) 上 | 185 | 194 | 201 | 218 | 225 | 63 |
| 同图右侧 | 210 | 209 | 208 | 208 | 203 | 101 |
| [砖墙 Clear](https://github.com/ApexMene/apple-hig/blob/ac9dcc290a387c58f013707cdd889bedea816b84/assets/images/materials-ios-liquid-glass-clear%402x.png) 左上 | 152 | 147 | 167 | 230 | 218 | 94 |
| 同图右上 | 127 | 146 | 142 | 136 | 121 | 90 |
| 同图右下 | 78 | 77 | 108 | 166 | 169 | 47 |

**可以复核的特征**是最亮的部分很窄，方向差大。深色样本的顶部比右侧亮得多，浅底右侧几乎没有亮峰，砖墙图上的强亮峰落在左上和右下。内侧还有较宽、较柔和的过渡。不同图片的背景、光照与姿态不同，不能从这三张图推断哪一种变体固定使用哪一个光源方向。也不能根据一张合成图反推出折射率或模糊半径。

#### 在真实界面尺寸下复查

用同一亮度算法逐行取七像素宽的中值，避开文字和图标。两张截图的单位都是原图像素。

| 参考图 | 采样位置 | 结果 |
| --- | --- | --- |
| [深色健康应用](https://github.com/ApexMene/apple-hig/blob/ac9dcc290a387c58f013707cdd889bedea816b84/assets/images/segmented-controls-activity-charts~dark%402x.png) | 右上角 Add Data 按钮，x = 443–449 | 黑色背景为 0。顶部 y = 74–76 依次为 72、60、36，中心 y = 103 为 26，底部 y = 132 为 65。 |
| [白底工具栏](https://github.com/ApexMene/apple-hig/blob/ac9dcc290a387c58f013707cdd889bedea816b84/assets/images/colors-liquid-glass-usage-correct%402x.png) | 两个图标之间，x = 359–365 | 顶部 y = 83–85 依次为 216、255、255。内部 y = 113 为 243。下方 y = 144–145 为 225、251。 |

[分享按钮](https://github.com/ApexMene/apple-hig/blob/ac9dcc290a387c58f013707cdd889bedea816b84/assets/images/color-liquid-glass-overview-clear%402x.png)和[主操作按钮](https://github.com/ApexMene/apple-hig/blob/ac9dcc290a387c58f013707cdd889bedea816b84/assets/images/color-liquid-glass-overview-tinted%402x.png)分别展示了环境选色和主动着色。分享图中的花、树枝与蓝天在玻璃里变软，黑色分享图标清晰。[开关](https://github.com/ApexMene/apple-hig/blob/ac9dcc290a387c58f013707cdd889bedea816b84/assets/images/toggles-ios-default-color~dark%402x.png)与[滑块示意](https://github.com/ApexMene/apple-hig/blob/ac9dcc290a387c58f013707cdd889bedea816b84/assets/images/sliders-no-tick-marks%402x.png)则显示了安静、接近实色的静止状态。网页不应将大圆参考图里约两像素的高光宽度硬编码到每个控件上。

### 4. 多个元素如何共享一块玻璃

[Adopting Liquid Glass](https://developer.apple.com/documentation/technologyoverviews/adopting-liquid-glass) 建议原生应用优先使用标准控件并审查自定义背景。Web 需要自己管理底图、前景和显示状态。可从公开 API 提炼三条控制原则。

1. **相邻元素共享环境。** [AppKit，19:35–20:58](https://developer.apple.com/videos/play/wwdc2025/310/?time=1175) 说明同一容器的元素共享自适应外观与取样区域。玻璃无法直接取样另一层玻璃。网页采集背景时应排除已经合成的玻璃和上层符号，避免递归重影。
2. **融合由分组、距离和身份决定。** [SwiftUI 自定义玻璃](https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views) 中，容器的 spacing 控制开始融合的距离。标识符让形状在过渡中保持身份。显式联合与接近时临时融合有不同用途。[UIKit，23:49–24:57](https://developer.apple.com/videos/play/wwdc2025/284/?time=1429) 说明同组元素接近后合成单一轮廓。检查 C37 的分合时，留意连接处是否残留内部高光和双重投影。
3. **玻璃和内容各自过渡。** [UIKit，21:30–22:12](https://developer.apple.com/videos/play/wwdc2025/284/?time=1290) 说明较大区域更不透明，前景文字由框架另外处理。[23:21–23:35](https://developer.apple.com/videos/play/wwdc2025/284/?time=1401) 建议通过效果本身来控制材质出现与消失。验收时把背景文字、前景图标和焦点框分开看。

### 5. 复测顺序

| 场景 | 操作 | 最重要的观察点 |
| --- | --- | --- |
| 文字镜片 | 从黑白标尺拖到文字上，在笔画中间停住 | 镜内笔画向弧边弯折，中心保持可辨。没有跨越全宽的彩色重影。 |
| 照片工具栏 | 固定工具栏，改变照片的缩放和位置 | 环境色和折射跟随照片。固定图标不随底图拉伸。 |
| 开关和滑块 | 按住、慢拖、反向后松开 | 按下时露出值，松开归位，实际开关和滑块值始终可读且操作有效。 |
| 分段选择 | 让镜片通过文字后停住 | 动画期间下层笔画可弯折，最终前景文字清楚。 |
| 菜单、侧栏、播放器 | 在后方滚动密集列表，切换明暗和降低透明度 | 大面板中央不会透出可与前景混淆的字迹，降级后焦点和交互仍可用。 |
| 分合控件 | 在刚接触的位置连续反向 | 同组轮廓平滑分离和连接，独立按钮不因距离相近就自动融合。 |

### 资料读取与测量边界

- 本次读取了 [WWDC 英文字幕存档](https://github.com/akash-sisodia/WWDC-Transcripts-2000-2026/tree/c840c6e62cf7b522a6bf84b59281be43338ae3ed) 中 2025 年的 219、284、310、323、356，以及 2026 年的 101、102、278、289。逐段核对 219 全文和其余讲座的相关片段。时间点来自字幕，不能据此推出逐帧触摸延迟。
- HIG 使用 [Materials 图文存档](https://github.com/ApexMene/apple-hig/blob/ac9dcc290a387c58f013707cdd889bedea816b84/foundations/materials.md)、[另一份 Materials 文本](https://github.com/realmaitreal/Human-Interface-Guidelines/blob/a502b92a77096820b4c52c529c74092a35010df4/Foundations/Materials.md)与 [Color](https://github.com/realmaitreal/Human-Interface-Guidelines/blob/a502b92a77096820b4c52c529c74092a35010df4/Foundations/Color.md) 交叉核对。开发资料使用 [Adopting Liquid Glass](https://github.com/Averyy/apple-dev-docs/blob/a3899878284ff9eb4114673b2c30a0bd75293cb6/documentation/TechnologyOverviews/adopting-liquid-glass.md) 和 [Applying Liquid Glass to custom views](https://github.com/Averyy/apple-dev-docs/blob/a3899878284ff9eb4114673b2c30a0bd75293cb6/documentation/SwiftUI/applying-liquid-glass-to-custom-views.md) 的公开镜像。图像按存档的 Git 文件标识核验，统计依据为镜像的像素数据。
- [2025 年 6 月 9 日 Apple 发布文](https://www.apple.com/newsroom/2025/06/apple-introduces-a-delightful-and-elegant-new-software-design/) 通过[第三方摘编](https://github.com/incrediblecrab/apple-os-documentation/blob/2f1662ccb3e8121db16a0cf65147785d71e77e2e/liquid-glass/apple-introduces-a-delightful-and-elegant-new-software-design.md)核对发布背景。摘编未完整保留原文。对环境反射、折射和取样范围的判断另有 WWDC 的直接讲解。
- 研究环境无法直接打开 Apple 讲座站点。本节没有使用 iPhone 或 Mac 实机新录屏，也没有把 Apple 官方视频作为本次网页作品。Apple 的私有实现、折射率、光源分布、色散幅度和弹簧常数均未取得。任何具体计算参数都需要按实际网页与素材独立验证。

## 二 · 公开实现与胶囊位移测量

**最值得观察的是一根直线经过镜片边缘时的轨迹。** 在一组公开的 Clear 胶囊测量中，顶边向内 3–4 pt 处采到的背景比当前像素更靠内约 21.7 pt，向内 13–16 pt 时只差约 1.8 pt。相同距离处，端帽与直边的偏移量也有差异。放大整块底图会让中心失准，均匀模糊会抹掉这段弯折。

本次直接查阅了七个开源仓库的固定版本，另用公开的分段数据做独立数值计算。下文将系统 API、第三方测量、本次拟合、ViquardUI 原版源码分开说明。未运行第三方应用，未从设备提取系统实现。所有数值均有特定上下文。

### 1. 先确定测的是什么

[Callstack 的 iOS 桥接](https://github.com/callstack/liquid-glass/blob/b7fd5abbabcd1dc5233d35c97c3f51bcb407d015/ios/LiquidGlassView.swift#L90-L135)在 iOS 26 及以上使用 `UIGlassEffect`，传入样式、交互标志和着色。其[容器](https://github.com/callstack/liquid-glass/blob/b7fd5abbabcd1dc5233d35c97c3f51bcb407d015/ios/LiquidGlassContainerView.swift#L27-L41)独立设置 `UIGlassContainerEffect.spacing`。可以用这些公开接口建立对照，接口本身没有给出负责折射的函数。

本次选取了 Flutter Liquid Glass 项目中的两套独立对照。

- [A/B 页面](https://github.com/whynotmake-it/flutter_liquid_glass/blob/9292da98aa1b07953cab098b725a988546f22414/packages/liquid_glass_renderer/example/lib/pages/glint_ab_page.dart#L8-L100)将原生与 Flutter 控件放在同一位置切换。[iOS 工厂](https://github.com/whynotmake-it/flutter_liquid_glass/blob/9292da98aa1b07953cab098b725a988546f22414/packages/liquid_glass_renderer/example/ios/Runner/AppDelegate.swift#L36-L58)确认原生一侧用的是 UIKit 的胶囊形效果。
- [SwiftUI 测试程序](https://github.com/whynotmake-it/flutter_liquid_glass/blob/9292da98aa1b07953cab098b725a988546f22414/packages/liquid_glass_renderer/example/tool/apple_match/apple/Sources/AppleMatchApp.swift#L48-L136)分别建立 `TabView`、玻璃融合容器、普通形状和玻璃按钮。单独的选区镜片、Clear 胶囊、Regular 菜单不能共用一次测量结论。

#### Clear 胶囊的分段数据

[公开 A/B 报告](https://github.com/whynotmake-it/flutter_liquid_glass/blob/9292da98aa1b07953cab098b725a988546f22414/packages/liquid_glass_renderer/example/tool/results/glass-research/refraction-ab/report.md#L1-L60)使用 iOS 27 的 iPhone 17 Pro 模拟器、300 × 64 pt 胶囊和周期 120 pt 的黑白锯齿渐变。[解码脚本](https://github.com/whynotmake-it/flutter_liquid_glass/blob/9292da98aa1b07953cab098b725a988546f22414/packages/liquid_glass_renderer/example/tool/results/glass-research/refraction-ab/ramp_decode.py#L5-L42)先用内部区域校正明暗，再把灰度还原为源坐标，选最近周期，剔除过暗、过亮像素，分区求中值。下表用正数表示从更靠内的位置取样。前两行来自该报告，其余由本次计算得到，单位均为 pt。

| 沿外沿向内的距离 | 1–2 | 2–3 | 3–4 | 4–6 | 6–8 | 8–10 | 10–13 | 13–16 | 16–20 |
|---|---:|---:|---:|---:|---:|---:|---:|---:|---:|
| 作者测得的系统顶边 | 35.5 | 27.1 | 21.7 | 15.8 | 10.3 | 6.8 | 4.0 | 1.8 | 0.1 |
| 作者测得的系统端帽 | 25.5 | 21.2 | 17.7 | 13.9 | 10.0 | 6.7 | 3.8 | 1.6 | 0.3 |
| 本次折射模型，顶边 | 35.58 | 27.06 | 21.47 | 15.69 | 10.50 | 6.93 | 3.84 | 1.52 | 0.19 |
| 本次折射模型，端帽 | 25.63 | 21.00 | 17.73 | 13.94 | 9.98 | 6.84 | 3.84 | 1.52 | 0.19 |
| 半径归一的四分之一圆，幅度 42.5 | 26.35 | 21.92 | 18.48 | 14.39 | 10.20 | 7.01 | 4.03 | 1.64 | 0.21 |
| 代入 ViquardUI 原版照片工具栏 L2 曲线 | 24.65 | 20.73 | 17.23 | 12.73 | 7.99 | 4.53 | 1.75 | 0.21 | 0.00 |

**数据边界。** 原报告中四分之一圆近似在端帽处更接近数据。按区间中点计算，距顶边 3.5 pt 时预测 18.48 pt，与对应中值相差 3.22 pt，不能把文中的 0.5 pt 描述推广到整个镜面。锯齿解码在超出半周期时会有歧义，表面高光和模糊也会影响灰度。作者明确称 Regular 的结果不可靠，折射实验没有真机复测。表中 pt 用来比较曲线形状，换到浏览器需先确定逻辑尺寸与输出像素比。

#### 独立计算方法

令 s 为距外沿向内的距离，b 为弧边带宽，u 从外沿的 1 降至内区的 0。取剖面斜率 `k·u²/√(1−u²)`，它在内区交界处的值和一阶导数都为零。积分后得到下式的等效传播高度 H。以垂直入射光在该表面按斯涅尔定律折射一次，求与背景平面的相交位置。为避免轮廓处的奇点，最外 1.5 pt 做平滑限幅。端帽再按水平方向分量衰减，这一项是经验校正。以下是可用 Python 标准库复算的独立实验。

```python
from math import acos, asin, atan, sin, sqrt, tan

def displacement(s, nx, b=20, k=0.6, n=1.47):
    if s < 0.075 * b:
        s = 0.0375 * b + s * s / (0.15 * b)
    u = max(0, 1 - s / b)
    q = sqrt(1 - u * u)
    theta = atan(k * u * u / q)
    H = b * (4.575 + k * (acos(u) + u * q) / 2)
    D = H * tan(theta - asin(sin(theta) / n))
    return D * (1 - 0.375 * nx**2 * max(0, 1 - s / (0.55 * b))**2)

samples = (1.5, 2.5, 3.5, 5, 7, 9, 11.5, 14.5, 18)
for nx in (0, 1):
    print([round(displacement(s, nx), 2) for s in samples])
```

取二维单位外法线 **N**，nx 是它的水平分量，源坐标为 **p − N·D**。沿一条法线，背景的内距是 `s + D(s)`。当其导数变负时，细线局部反转，因此透射本身就能产生压缩倒像。要验证环境反射，需另看光源或观察角变化时的响应。

固定 b = 20、n = 1.47 后，在顶边样本上试算斜率系数、拟合传播高度并取整，再用端帽数据估计方向衰减。九个分箱中点与公开中值之间的均方根误差分别为 0.16 和 0.10 pt。**这是对同一批汇总数据的样本内拟合。** 该误差不能表示交付页面与真机之间的像素差。模型参数并非 Apple 公布的数值，等效高度也无法确定真实玻璃厚度。原版一行仅把高度 64 代入 [`studio-var-glass.ts`](https://github.com/ViquardProject/ViquardUI/blob/0e1b643fef6f53eb2b3ed643d5ed05434efc104e/apps/lab/studio-var-glass.ts#L24-L43) 的数学表达式，不含图像过滤、设备像素比和后续合成。

### 2. 六条实现路径各自解决了什么

| 路径与固定版本 | 从源码核实的行为 | 需要防止的误判 |
|---|---|---|
| [Kube 的 CSS 与 SVG 实验](https://github.com/kube/kube.io/blob/bd091c537fd502f2d1d4d60817e6f05626508e6b/app/data/articles/2025_10_04_liquid_glass_css_svg/article.mdx#L98-L114) | [先按截面求导再求光线偏移](https://github.com/kube/kube.io/blob/bd091c537fd502f2d1d4d60817e6f05626508e6b/app/data/articles/2025_10_04_liquid_glass_css_svg/lib/displacementMap.ts#L10-L52)，[将方向编码进 RG](https://github.com/kube/kube.io/blob/bd091c537fd502f2d1d4d60817e6f05626508e6b/app/data/articles/2025_10_04_liquid_glass_css_svg/lib/displacementMap.ts#L126-L143)。凸面中央平坦，边缘向内取样 | 原文假设只有一个折射界面，底面紧贴背景。增加光学厚度会加大横移，无法代替反射 |
| [Shu Ding 的 SVG 原型](https://github.com/shuding/liquid-glass/blob/a2d2e847f793430e3409a52927af815a23f4d372/liquid-glass.js#L259-L279) | 把局部坐标向中心缩放，[生成位移贴图](https://github.com/shuding/liquid-glass/blob/a2d2e847f793430e3409a52927af815a23f4d372/liquid-glass.js#L210-L245)，拖动时由浏览器重采样背景 | 若使用原始最大位移的一半作为 SVG scale，通道有效范围只有原始最大值的正负四分之一。强位移会被截平，需检查轮廓附近的线条 |
| [rdev 的 React 组件](https://github.com/rdev/liquid-glass-react/blob/ac48eab18d1f7f444ae30002d240cae29c863a21/src/index.tsx#L55-L124) | 三路不同幅度的位移合成颜色，[文字保留在独立前景](https://github.com/rdev/liquid-glass-react/blob/ac48eab18d1f7f444ae30002d240cae29c863a21/src/index.tsx#L190-L240) | [动态贴图生成器](https://github.com/rdev/liquid-glass-react/blob/ac48eab18d1f7f444ae30002d240cae29c863a21/src/shader-utils.ts#L105-L124)写入的 alpha 恒为 255，滤镜矩阵保留 alpha。只看名为 EDGE_MASK 的节点无法断言中心跳过了三路处理 |
| [LiquidGlassJS 的 WebGL2 实现](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/packages/core/src/gl/renderer.ts#L95-L185) | 先平滑合并距离场，再按合并梯度向内取样。蓝通道比红通道偏移更大。相邻轮廓只生成一次边界 | [强度曲线](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/packages/core/src/optics.ts#L24-L38)采用指数拟合。[高光](https://github.com/Surdeddd/liquidglassjs/blob/d44712cd66d207488489f37bce8f5426cab79832/packages/core/src/gl/renderer.ts#L206-L215)随二维光向和底色变化，不能据此推断有环境图反射 |
| [Kyant 的 Compose 实现](https://github.com/Kyant0/AndroidLiquidGlass/blob/28df770f7a7b4e5aec58b3a27e4e242c72739625/backdrop/src/commonMain/kotlin/com/kyant/backdrop/effects/Lens.kt#L22-L55) | 参数在上传前改为负号，[着色器](https://github.com/Kyant0/AndroidLiquidGlass/blob/28df770f7a7b4e5aec58b3a27e4e242c72739625/backdrop/src/commonMain/kotlin/com/kyant/backdrop/internal/Shaders.kt#L63-L84)沿外法线反方向取样。[滑块](https://github.com/Kyant0/AndroidLiquidGlass/blob/28df770f7a7b4e5aec58b3a27e4e242c72739625/app/src/commonMain/kotlin/com/kyant/backdrop/catalog/components/LiquidSlider.kt#L145-L208)把按压、轨道显露、模糊和透镜强度放在一起控制 | [色散分支](https://github.com/Kyant0/AndroidLiquidGlass/blob/28df770f7a7b4e5aec58b3a27e4e242c72739625/backdrop/src/commonMain/kotlin/com/kyant/backdrop/internal/Shaders.kt#L118-L157)按象限变号，属于视觉设计。真实透明色散需要和波长相关的折射率及有变化的背景 |
| [Flutter Liquid Glass](https://github.com/whynotmake-it/flutter_liquid_glass/blob/9292da98aa1b07953cab098b725a988546f22414/packages/liquid_glass_renderer/lib/assets/shaders/gpu/geometry_fragment.glsl#L88-L98) | 按合并梯度长度减弱连接处折射，使用[限定宽度的圆弧曲线](https://github.com/whynotmake-it/flutter_liquid_glass/blob/9292da98aa1b07953cab098b725a988546f22414/packages/liquid_glass_renderer/lib/assets/shaders/liquid_glass_final_render_core.glsl#L545-L576)，并[分别处理阴影、表面色与高光](https://github.com/whynotmake-it/flutter_liquid_glass/blob/9292da98aa1b07953cab098b725a988546f22414/packages/liquid_glass_renderer/lib/assets/shaders/liquid_glass_final_render_core.glsl#L440-L510) | 最薄的连接处可能出现方向抵消，强行归一化会把微小误差放大成闪点。先减弱偏移，再保护零长度法线 |

### 3. 光照与操作应分场景检查

- **高光。** 第三方[设备与模拟器对照](https://github.com/whynotmake-it/flutter_liquid_glass/blob/9292da98aa1b07953cab098b725a988546f22414/packages/liquid_glass_renderer/example/tool/results/glass-research/glint-hdr-and-inset/report.md#L66-L96)在灰底 Regular 胶囊顶边的前四个物理像素行测得相对内部亮度增量。iPhone 15 为 55、39、16、13，模拟器为 27、18、9、7。差异集中在很窄的边沿，不能按整圈或整片统一增亮。SDR 视频也不能证明 HDR 峰值。
- **内阴影。** 同一项目的[方向性内阴影观察](https://github.com/whynotmake-it/flutter_liquid_glass/blob/9292da98aa1b07953cab098b725a988546f22414/packages/liquid_glass_renderer/example/tool/results/glass-research/glint-hdr-and-inset/report.md#L125-L151)指向顶壁内侧约 7–12 pt 的暗带，侧边暗带更贴近边缘，底边很弱。阴影主要削弱透射光，局部高光应能盖过它。
- **底栏与选区。** [底栏测量](https://github.com/whynotmake-it/flutter_liquid_glass/blob/9292da98aa1b07953cab098b725a988546f22414/packages/liquid_glass_renderer/example/tool/apple_match/references/ios27-iphone17pro-bottom-bar/README.md#L46-L96)报告按压时整栏约放大 4%，选区保持中心图标大小，折射和色散集中在上下约 3–4 pt 窄带。快速水平滑动主要压低高度。作者对[时间轴](https://github.com/whynotmake-it/flutter_liquid_glass/blob/9292da98aa1b07953cab098b725a988546f22414/packages/liquid_glass_renderer/example/tool/apple_match/references/ios27-iphone17pro-bottom-bar/loupe-dynamics/README.md#L1-L39)重新标定过，单次越过平衡位置比精确时长更值得参考。

### 4. ViquardUI 原版诊断与验收

以下源码链接固定在本次工作开始时的提交 `0e1b643`。验收项是可重复的检查方法，实际通过情况需另见本次运行记录。

| 原版可见风险 | 对照动作 | 看到什么才算有效 |
|---|---|---|
| [图片着色器](https://github.com/ViquardProject/ViquardUI/blob/0e1b643fef6f53eb2b3ed643d5ed05434efc104e/packages/glass/shader.ts#L90-L126)有折射和方向性高光，倒影却由固定的压缩坐标与下半部翻转层产生 | 固定镜片与光源，移动黑白细线，再固定细线仅改光向 | 透射线与背景同步弯折。固定内容时高光能沿曲面移动，背景不会跟着亮斑平移。反射方向采到的授权环境内容可单独测试 |
| 同一着色器沿外法线负向读红色，正向读蓝色 | 灰底、黑白尺和高对比字形轮换，比较两侧色序 | 若模拟普通玻璃的正常色散，蓝光向内采样更多。纯灰底不应凭空出现固定彩边 |
| [局部投影](https://github.com/ViquardProject/ViquardUI/blob/0e1b643fef6f53eb2b3ed643d5ed05434efc104e/apps/lab/setting-glass.ts#L46-L64)按 4 或 6 个同心层缩放，直边上也会引入切向缩放 | 让斜线缓慢穿过长条菜单的直边与圆角 | 除轮廓反转外，笔画连续、无多层台阶。平直顶边的位移以垂直分量为主 |
| [双按钮分合](https://github.com/ViquardProject/ViquardUI/blob/0e1b643fef6f53eb2b3ed643d5ed05434efc104e/packages/components/nav/nav-union-glass.ts#L68-L95)已有共用梯度，高光是固定方向的对称亮度项 | 在分合临界点前后慢拖并反向 | 连接颈部无内部描边、双影或单帧尖闪。分离后两个端帽各自恢复，按钮命中区不随装饰桥变化 |
| [文字镜片](https://github.com/ViquardProject/ViquardUI/blob/0e1b643fef6f53eb2b3ed643d5ed05434efc104e/apps/lab/curve.ts#L1-L39)与 WebGL 路径使用两种剖面 | 相同视口和同一背景下切换 L1、L2，再切到降低透明度 | 记录每条路径实际保留的效果。检查输入、聚焦和文字清晰度，也检查背景失效后是否会留下旧图 |

视频建议同时保留自然图像和标尺。自然图像能检查材质与内容间的关系，标尺适合定位反向采样、色散、重复笔画与时序问题。位移统计应读取压缩前的无损帧，避免视频编码的色度抽样干扰判断。

## 三 · 光路推导与曲面实验

玻璃移过一条线时，最容易看出问题的地方是边缘。中心的线应保持清晰，接近曲面后才弯曲。镜片外侧的物体还可能在窄边里出现倒影。分别移动镜片内外两块色标，就能检验两条光路是否各自采到了正确的位置。

以下计算是针对 ViquardUI 的独立数值研究，用来指导实现和验收。参数由研究者选定。它们不能代表 Apple 的内部着色器、光学常数或设备测量结果。文中的基线来自仓库提交 `0e1b643f` 的 `packages/glass/shader.ts`。

### 1. 为什么原圆镜看上去有重影

原本的图像模式已使用 GLSL 的折射函数。问题集中在三个地方。

- 按下圆镜后，绿色通道的采样半径在距中心 0.8233 倍半径和 0.9593 倍半径处各调转一次方向。一次笔画经过弧边就可能被重复采样。边缘又叠加了固定变换的 `mirrored` 和 `bounce`，即使外侧景物改变，它们也不一定能反映相应的环境。
- 在半径为 90 CSS px 的例子里，旧版最大的红蓝间距达 2.1 CSS px。红光比蓝光向内取样更远，次序与下文的普通透明光学玻璃相反。
- 固定颜色的光斑只能体现光源。要让用户看到环境反射，必须根据反射方向从可用的背景或环境图上取得有位置含义的颜色。

### 2. 从同一张曲面出发

沿用页面坐标，x 向右，y 向下，z 朝向观看者。正交视角下，从眼睛指向背景的单位向量为 I=(0,0,−1)。令 p 为当前像素在镜片中的位置，g 为轮廓的二维单位外法线，h 为表面到背景的垂直距离，s 为表面向外下降的坡度。三维法线和两条光线由 [Khronos 的折射定义](https://github.com/KhronosGroup/OpenGL-Refpages/blob/4bdf67a73d040f79bd7b087f5c1e588809e1f329/es3.0/refract.xml)与[反射定义](https://github.com/KhronosGroup/OpenGL-Refpages/blob/4bdf67a73d040f79bd7b087f5c1e588809e1f329/es3.0/reflect.xml)给出。

```text
N = normalize((s gx, s gy, 1))
T = refract(I, N, 1/n)
R = reflect(I, N)
透射落点 = p + h T.xy / (−T.z)
反射落点 = p + h R.xy / (−R.z)    仅在 R.z < 0 时成立
```

当 n>1 且曲面凸起时，T.xy 朝内，R.xy 朝外。R.z>0 的反射线指向观看者一侧，可以勾勒窗光、天空或其他模拟环境。R.z 接近零时，射线与背景几近平行，落点在远处。此时应衰减屏幕采样，逐步改用环境照明。将坐标简单夹到纹理边界会把边界像素拉成一条长色带。

这个模型把底图当成玻璃背面的着色平面，只计算一次入射折射。若背面还有空气间隙，还要考虑第二次折射、全反射和遮挡。二维网页能观察到的环境仅限于应用提交的内容。

#### 初始试验剖面

设半径为 r，ρ 为到圆心距离除以 r。下面的剖面让 h 的导数和法线严格匹配。浅拱负责中心的轻微放大，外侧 20% 负责快速改变方向。

```text
u = clamp((ρ − 0.80) / 0.20, 0, 1)
z = sqrt(1 − 0.91 u²)
h/r = H − 0.045 ρ² − (0.32 / 0.91)(1 − z)
s = −d(h/r)/dρ = 0.09 ρ + 1.60 u / z
```

实验采用 H=0.85、n=1.49。交付版使用本文开头的平滑剖面。下表把试验中的屏幕位置、透射位置、反射位置都表示为半径的倍数。反射列的空项表示射线朝上，不能在背板上取样。

| 显示半径 ρ | 原版透射位置 | 试验透射位置 | 试验反射位置 | 精确界面反射率 |
|---:|---:|---:|---:|---:|
| 0 | 0 | 0 | — | 3.87% |
| 0.50 | 0.483 | 0.488 | — | 3.87% |
| 0.80 | 0.773 | 0.781 | — | 3.87% |
| 0.85 | 0.769 | 0.724 | — | 3.95% |
| 0.90 | 0.684 | 0.671 | — | 4.86% |
| 0.93 | 0.651 | 0.641 | 3.032 | 6.71% |
| 0.96 | 0.640 | 0.611 | 1.824 | 11.26% |
| 0.98 | 0.645 | 0.589 | 1.478 | 18.19% |
| 1.00 | 0.660 | 0.559 | 1.213 | 37.10% |

中心放大约 2.6%。这一试验剖面只在 ρ=0.80 处折返一次，透射图像在外圈自然反向。H 取 0.72、0.75、0.80、0.85 的四次试验都只有一次折返。取 0.68 时出现第二次折返，说明按压动画也要检查中间帧。这个折返适用于演示圆镜，阅读面和控件前景应保持稳定。

反射对采样质量要求更高。ρ=0.98 处的反射落点导数约为 −14.26，源图和显示尺寸一一对应时，径向移动一个显示像素就跨过约 14 个源像素。用单次双线性采样读取小字容易闪烁。优先对背景预滤波，或依据采样范围沿径向加权取样。超出可靠区域时衰减反射细节。

### 3. 反射强度和色散

界面反射率 F 可按 [PBRT 的非偏振介质公式](https://github.com/mmp/pbrt-v4/blob/b606ad9939ba076952c99e3a1a3e0a5d10f37fd9/src/pbrt/util/scattering.h)计算。移动端常用 [Filament 中的 Schlick 近似](https://github.com/google/filament/blob/e617d5e7de692885c60b940c521f4a9c4eb25e39/shaders/src/surface_brdf.fs)。令 c 为视线与法线夹角的余弦，正视时 c=N.z。

```text
F₀ = ((n − 1)/(n + 1))²
F ≈ F₀ + (1 − F₀)(1 − c)⁵
线性光输出 = (1 − F) × 透射颜色 + F × 反射颜色
```

n=1.49、入射角 60° 时，精确值为 8.75%，近似值为 6.88%。80° 时分别为 38.60% 和 40.91%。若已为折射算出透射角余弦，可复用它求精确值。反射中的灯光应随法线、视角或触点改变，同一光源不应再被边框重复叠加。混合前把 sRGB 转到线性光，输出时编码一次。

色散量级另用一款有公开目录数据的玻璃验证。[SCHOTT N-BK7 数据](https://github.com/polyanskiy/refractiveindex.info-database/blob/e6d15e364f70de1cad8a96a20f75689f2fba8b21/database/data/specs/schott/optical/N-BK7.yml)的 Sellmeier 系数给出 656.3、546.1、486.1 nm 处的折射率分别为 1.514321、1.518721、1.522379。把三个数分别代入同一试验剖面，半径 90 CSS px 时，红蓝落点间距在中心为 0，在 0.8r 处仅为 0.019 CSS px，在最外缘达到 0.378 CSS px。短波蓝光反采样更靠中心。均匀灰色背景即使取了三个不同位置也应保持灰色。以上三条谱线只用于估计量级，不能等同于显示器的三种基色。

### 4. 两块玻璃靠近时的表面

C37 对话工具的 `packages/core/fusion.ts` 已经提供了连续隐式曲面。令 a 为两圆心间距的一半，k 是平滑区半宽，r 是半径，原点取两圆心中点。中段与外侧对应的场为

```text
|x| < k     f = (1 − a/k)x² + y² − [r² − a(a − k)]
|x| ≥ k     f = (|x| − a)² + y² − r²
```

当 k>0 时，在 ±k 处场值与一阶导数都连续。用同一份 f 决定轮廓和光线方向，融合处就不会残留两个相交圆的高光。中心颈部半宽由 √[r²−a(a−k)] 给出，根号内为负时两块分开。断开瞬间中心梯度为零，应让横向法线分量趋近零。非等比拉伸时，位置按变换矩阵计算，法线按逆转置变换后重新归一化。

取半径 22 CSS px、圆心间距 56 CSS px，在分离进度 0 到 1 之间检查 1,001 个样本。曲面两段在每个正 k 的交界处都通过了场值和一阶导数的连续性检验。进度 0.66 时，中心颈部恰好收至零。

### 5. 如何验证实际画面

1. **隔离透射。** 只改变镜片内部的黑白标尺，保持外侧色块和光源不动。检查中心连续性、弧边折返、松手恢复和快速反向时的纹理同步。
2. **隔离反射。** 保持中央图样不变，只移动镜外色块。试验剖面中，把色块置于 1.2r 到 1.6r 之间应主要影响最外缘，中央笔画不动。只移动模拟灯光时，亮斑应沿弧面滑动。
3. **排除伪影。** 测均匀灰、黑白细线、纹理边界和字形。检查彩边是否仅随底图对比出现，边缘是否拉丝或闪烁。关闭透明效果时确认仍能看清选中状态与焦点。
4. **检查融合。** 在两圆相交、刚断开和重新连接的前后逐帧检查。只应有一条外轮廓，中心不应瞬闪，背景也不应在两块玻璃上重复绘制。

**复算方法**　用 Python 3 运行源代码包中的 `research/reproduce/optics/probe.py`，无需第三方依赖。脚本逐点比较 10,001 个半径样本的向量解与角度解，检查法线、方向和颜色次序，并写出 `profiles.csv`。数值检查衡量的是上面的模型。实际浏览器效果、性能和辅助功能需要分别验证。

### 6. 公开原生录屏与实装控件

这次对照的旧版是修改前归档的单页。新版取同一批浏览器组件，使用原片展示时间戳，保留 Viquard 图标与中文内容。三组共 544 个时刻，其中 357 个来自底栏拖动，103 个来自滑块，84 个来自触屏菜单。额外保留深色系统菜单连续 40 帧。公开附件及作者说明见配套资料包的 `device-lab/refs/device/sources.md`。

| 实验 | 帧号，从 0 开始 | 旧版 | 新版 | 未消除的差异 |
| --- | --- | ---: | ---: | --- |
| 底栏（C10）下沿位置平均绝对误差 | 80–358 | 9.14 px | 2.98 px | 原片有上沿裁切。由胶囊中心反推输入，部分笔画错开数帧 |
| 底栏（C10）外侧阴影灰度平均绝对误差 | 80–358 | 18.88 | 2.59 | 内侧灰度误差从 12.98 升至 13.98 |
| 滑块（C04）弧边蓝轨峰厚平均绝对误差 | 127–196 | 18.86 px | 5.09 px | 峰厚中位数 49 px，原片 46 px |
| 菜单（C19）归一化展开宽度均方根误差 | 3–34 | 4.34% | 1.15% | 原片与控件的行数、图标和背景文字不同 |

底栏为第三方应用嵌入的 UITabBar。作者同时列出真机和模拟器，ReplayKit 与画幅支持 13 Pro Max 的判断。开关静态参照来自作者标注的 iPhone 17 Pro 系统设置。滑块与紫底菜单的录制设备未核实。深色菜单具备真机录屏标记，作者未给型号。局部读数不能外推为整体视觉相似度。

完整组件样例通过 `bindSpecular` 与 `bindRadiance` 绑定触点和移动高光。加载 `viquard.css` 的独立应用在启用 L1、L2 时调用导航包的 `prepareOptics()`，以安装触屏菜单曲线和可用的折射滤镜。只加载 `base.css` 的基础包保留菜单语义、焦点、分栏和轻量渐隐。可登记的底图、图标路径和标签由对应组件采样，未登记的普通 DOM 交给浏览器合成器。未支持该滤镜的浏览器保留静态底图边带与触点照明。文字、表格数据、输入内容和焦点均由原控件持有。

重新构建后，`dist/Liquid-Glass-Components.html` 默认启用增强档与彩色底图。C19 可用鼠标走过“操作 → 移动到 → 归档 → 去年”。窄屏会切换到逐级进入的单列，返回可逐层恢复焦点。限制动效、增强对比和减少透明度设置仍优先。仅在取消「保持玻璃档位」后允许按负载降档，之后可在渲染质量中重新选择光学档。

<a id="drag"></a>
### 7. 分段选择和滑块的拖动回归

本节“修复前”是第 6 节的新版。彩色画廊回放与灰底 SwiftUI 对照采用两组不同的手势。全程保留相同的尺寸、配色和输入路径后再比前后版本。

| 彩色画廊连续拖动段 | 修复前 | 修复后 |
| --- | ---: | ---: |
| 分段选择（C08）选区中心与已送达指针最大距离 | 36.73 CSS px | < 0.1 CSS px |
| 滑块（C04）把手中心与已送达指针最大距离 | 3.55 CSS px | 0.96 CSS px |
| 滑块（C04）把手宽度范围 | 48.36–66.13 CSS px | 54.55–59.39 CSS px |

彩色回放用 Chromium 增强档，视口 1010 × 730，设备像素比为 2。按住原选区或把手的中心，每 16 ms 采集一次，共 146 个时刻。表中取编号 15 到 116，视频每隔一个时刻取一张画面。分段直接约束已抓住的中心位置，宽度和松手吸附仍由弹簧控制。从未选中的分段开始拖动时，旧选区有一次过渡。滑块小步进时按实际指针连续移动，数值与可访问性状态遵守原步进。只有较快的滑动才产生明显的方向性形变。超出范围时仍有弹性。

两种控件的每个连续输入帧各发送一次镜片状态。旧版 C04 每帧两次，旧版 C08 主要通过字稿和 CSS 绘制，没有这一事件。该计数不能解释为 GPU 绘制次数。手机回放直接核对送达页面的 pointermove，分别使用 390 px 深色增强档、375 px 从右向左中档、320 px 减少动态效果基础档。检查两端、折返、拖动中未提交、松手只提交一次及画布回收。中断测试另行覆盖取消。受控时钟测的是几何和图像，不能用于推断实际响应延迟。

灰底对照取自 [@matinzd 的 SwiftUI Slider 录屏](https://github.com/expo/expo/issues/49075)。原始触点、设备和实际系统版本未核实。取第 122 至 224 帧，按时间戳和蓝轨端点重放，统计可见的第 127 至 196 帧。每帧截取 516 × 192 像素，横坐标 258 对准填色终点。蓝轨弧边厚度取 x 在 [122,230)、y 在 [58,122) 的各列中蓝色减红色超过 90 的最大像素数。上缘色差峰值取 x 在 [226,290)、y 在 [10,69) 的最大蓝色减红色。两项均按合成后画面取值。

| 70 帧平均绝对误差 | 修复前 | 修复后 |
| --- | ---: | ---: |
| 弧边蓝轨厚度 | 5.09 px | 3.53 px |
| 上缘蓝红通道差 | 29.69 | 22.14 |

快速折返时仍有瞬间偏差。第 165 帧原片上缘色差 38，网页为 104。两项均为同一校准样本上的局部特征，不能换算为材料反射率或视觉相似度。网页用登记的轨道、字稿与背景纹理做屏幕空间近似，未在实体 iPhone 上测试。

补充检查在按住期间从 L2 切到 L0。之前基础档按统一的 1.1 倍显示把手，导致切换时突然收窄。现在两档用同一尺寸表示稳定按住，基础档撤回采样画布，保留原生内容、透明外壳和随输入变化的光照。回归手势中分段宽度在切换前后均为 90.13 CSS px，滑块均为 57.24 CSS px。分段的绝对宽度随布局变化。系统减少动态效果时仍禁用缩放。
