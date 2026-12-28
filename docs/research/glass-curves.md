# 玻璃的接触、滑动与回落

最容易看清差异的是[侧边检查器](../../index.html?glass=1#C61)。按住圆角滑块两秒，沿同一路径往返，再去调饱和度。停住时仍能透过把手看到轨道，转向时反光跟着换边。松手后把手回到静态的白色胶囊。数字框和图片从同一个值更新。

本次复查使用已有的 Apple 开发者资料镜像、录屏和本地测量表。网络访问受限，未在实体 iPhone 上新增采集。网页底图由应用主动提供。所有数值都是 Web 实现的拟合或设计选择，Apple 没有公布这些曲线和着色参数。

## 三组独立观察

| 观察量 | 取样 | 时间窗 | 三次贝塞尔控制点 | 留出样本的归一化均方根误差 |
|---|---|---|---|---|
| 底栏胶囊下缘外扩 | 13 点，352 → 369 px | 200 ms | (0.697, 0) (0.345, 1) | 4.17% |
| 底栏胶囊中心回位 | 17 点，874.7 → 833.0 px | 283.33 ms | (0.264, 0) (0.337, 1) | 0.98% |
| 菜单宽度到峰值 | 19 点，相对稳定宽度 0.42743 → 1.02663 | 38.33–225 ms | (0.305, 0.93) (0.716, 1) | 2.71% |

底栏取自 [iOS 26.2 原生 UITabBar 问题附件](https://github.com/gunumdogdu/cupertino_native_better/issues/9)的第 64–76 和 358–374 帧。作者同时测过真机与模拟器，画幅和录屏元数据支持 13 Pro Max 真机推断，但未单独确认此附件。胶囊上缘存在裁切，故只量下缘。菜单取自[原生菜单展开样本](https://github.com/software-mansion/react-native-screens/issues/3862)，设备未独立核实。该片开头已经发生位移，拟合保留非零初速度。另参照[深色菜单样本](https://github.com/0xCUB3/wBlock/issues/922)及[滑块样本](https://github.com/expo/expo/issues/49075)判断局部轮廓，未混入表中数据。

按帧的原始呈现时间归一化。用偶数序号拟合，用奇数序号检验。先反解曲线横坐标，再计算同一时刻的位移误差。对压缩和边缘检测的孤立偏差采用平滑 L1 损失，尺度 0.05。终点速度为零，控制点保留三位小数后再测误差。菜单以动作起点为零、峰值为一。下缘幅度只有 17 px，受压缩噪声影响较大，因此这条曲线只调接触高光，位置始终由手势决定。留出帧来自同一次动作，不能据此外推其他设备或整体相似度。

## 交互规则

- **直接拖动**　指针决定目标值，保留抓取点偏移。超过端点只让外壳形变。滑块和分段选择分别处理轨道、文字与边缘。对照[原生控件的按住和释放](interaction-evidence.md)与[触点偏移观察](elastic-pull.md)。
- **光学层**　共享 WebGL2 画布跟随当前把手，用当前轨道及已登记的底图计算透射和边缘反射。面板优先于卡片。画廊以外的纯色底使用所在区域的底色。可见的静态表面按实际圆角生成折射边缘。分栏、滚轮、标签等小镜片在支持的浏览器使用局部位移滤镜。录屏中的反光方向来自指针位置与速度。
- **侧边检查器**　`surfaceMarkup` 与 `bindSurface` 默认组合公共滑块工厂和绑定。手势、键盘、数字输入、还原、取消与重新打开共用状态。从实际按钮展开，宽屏停靠行末，窄屏停靠下方，横向布局支持 RTL。文字保持原有长宽比。详见[面板形变与中断](../design/shared-motion.md)。
- **快速反向**　取屏幕当前矩阵、透明度和活动宽度后再取消上一段。弹层按剩余路程缩短持续时间。抽屉和轮播将释放速度带入起始切线，滚轮和镜片继续使用弹簧或惯性积分。主动拖动不会经过固定的进度曲线。
- **层级和隐私**　静态文字、表单值和焦点保留在各自的语义层。光学层没有自己的可编辑内容。输入框、密码、文档正文与已改写的示例文字不作为场景文字采样源。默认保持 L2 的活动镜片与后续采样密度。用户取消保持选项后才按负载调整档位。失去 WebGL 上下文、系统减少动态效果或要求不透明时保留可操作的降级控件。

## 其余动作怎样取值

| 动作 | 参考模型 | 时长 | 控制点 |
|---|---|---|---|
| 搜索与工具栏重排 | 角频率 32 rad/s，阻尼比 0.97 | 210 ms | (0.190, 0) (0.106, 1) |
| 无来源面板滑入 | 20.5 rad/s，0.96 | 312 ms | (0.188, 0) (0.140, 1) |
| 短提示与内容显现 | 38 rad/s，1.00 | 160 ms | (0.169, 0) (0.214, 1) |
| 指针初触 | 48 rad/s，0.89 | 104 ms | (0.183, 0) (0.316, 1) |

这些曲线按[运动令牌](../design/motion.md)的阶跃响应每毫秒取值后拟合。时长是参考窗口，具体组件按剩余距离、输入速度和交互阶段调整。下缘曲线用于 174 ms 的高光增强，进入悬停先给 104 ms 的短响应，离手后用 194 ms 平滑消退。

### 短动作与反向

桌面选择器沿用 55 ms 的入口和 215 ms 的退出窗口。入口采用内容显现曲线，在 60 Hz 下前三次采样的理论不透明度约为 56%、89%、99.5%。中间反向时读出屏幕不透明度，再把时长乘以剩余差值的平方根。此处选择固定加速度下的路程关系，以缩短短途回退。实际显示的帧数随刷新率变化。

对话工具菜单的触屏收回分为收边、缩到圆珠、回到入口和交还按钮。第一段在总时间的 22% 内缩短 3.2% 标称路程。前段尾速 `0.032 / 0.22 × 0.46 / 0.35` 与后段初速 `0.968 / 0.45 × 0.04 / 0.45` 都约为 0.191。这个标量用于衔接两段节奏。圆珠与入口位置随窗口变化，二维路径还受实际几何影响。在改变方向前减速到零。复选框的勾选、评分填色和验证码边缘分别处理接触与显色，避免把弹性尺寸曲线用在透明度上。线性变化只保留给匀速进度、部分淡出或离散可见性等适用情形。

额外用[UIKit 模拟器开关轨迹](../../tests/fixtures/switch-motion.json)核对小控件形变。把手外宽在 0–153 ms 和 153–295 ms 分别拟合为 `(.410,0,.279,1)` 与 `(.203,0,.763,1)`，两段均方根误差 0.317 和 0.147 pt。旋钮、图表、图片对比和分隔条按自身大小缩放振幅。字段切换使用 70–375 ms 的中心轨迹，`(.374,.205,.196,1)` 的归一化平均绝对误差为 1.49%。误差衡量被拟合的单个观察量。

## 复核资料

1. [Apple · Meet Liquid Glass，03:38](https://developer.apple.com/videos/play/wwdc2025/219/?time=218) 与[同场 06:13](https://developer.apple.com/videos/play/wwdc2025/219/?time=373)描述触点、形变和背景对可读性的影响。
2. [Apple · UIKit，18:07](https://developer.apple.com/videos/play/wwdc2025/284/?time=1087)说明滑块把手的动量和伸展。[同场 13:43](https://developer.apple.com/videos/play/wwdc2025/284/?time=823)说明按钮和浮层的连续变化。
3. [Apple · SwiftUI，07:05](https://developer.apple.com/videos/play/wwdc2025/323/?time=425)及[玻璃容器，19:51](https://developer.apple.com/videos/play/wwdc2025/323/?time=1191)用于判断组内形态和进入方向。
4. [Apple · Mac 控件，11:27](https://developer.apple.com/videos/play/wwdc2025/310/?time=687)及[滑块着色，16:03](https://developer.apple.com/videos/play/wwdc2025/310/?time=963)用于区分桌面与触摸反馈。
5. [Apple HIG · Materials](https://developer.apple.com/design/human-interface-guidelines/materials)、[Sliders](https://developer.apple.com/design/human-interface-guidelines/sliders)、[Segmented controls](https://developer.apple.com/design/human-interface-guidelines/segmented-controls)、[Toggles](https://developer.apple.com/design/human-interface-guidelines/toggles)用于核对交互层、精确数值输入、方向与状态表达。
6. [Apple · Applying Liquid Glass to custom views](https://developer.apple.com/documentation/swiftui/applying-liquid-glass-to-custom-views) 与 [GlassEffectContainer](https://developer.apple.com/documentation/swiftui/glasseffectcontainer)提供交互响应与分组原则。
7. [W3C · CSS Easing Functions](https://www.w3.org/TR/css-easing-1/) 与 [Web Animations](https://www.w3.org/TR/web-animations-1/)列出浏览器曲线和时间线的定义。

[49 个时间点](../../tests/fixtures/glass-points.json)和[拟合脚本](../../tools/fit-glass-curves.py)可供复算。在装有 NumPy 和 SciPy 的环境中，从项目根目录运行 `python3 tools/fit-glass-curves.py`。构建后运行 `node --test tests/glass-curves.test.mjs` 检查误差、静止切线、检查器复用与文字边界。浏览器层另有[面板纹理和换手测试](../../tests/inspector-glass.browser.mjs)及[编辑与重置测试](../../tests/copy-editor.browser.mjs)。
