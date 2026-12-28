# 玻璃被拉开、回弹和重新融合时发生了什么

[文档](../README.md) · [试用 C37](../../index.html?theme=dark#C37) · [接入说明](../usage.md) · [既有原生控件测量](interaction-evidence.md)

C37 默认分开。按住波形，沿船尾的白色水纹向左下移动，松手后查看波形恢复原位。向右推也只改变间距。需要检查分合实验时，先点「融合」或调节滑块。可把滑块依次停在 0%、45%、65%、67%、75% 和 100%，单独检查轮廓。

## 逐帧观察

以下时间相对各自的公开原片。复核时截取局部时间段逐帧查看，只有片中可见的形状、颜色和顺序能直接从画面判断。视频无法给出手指施力、精确输入时延或系统内部公式。

| 片段 | 可见变化 | 在本项目如何检查 |
| --- | --- | --- |
| [Meet Liquid Glass，03:38](https://developer.apple.com/videos/play/wwdc2025/219/?time=218) 和 [04:29](https://developer.apple.com/videos/play/wwdc2025/219/?time=269) | 接触时表面随动作偏转。滑块抬起，蓝色轨道端点在透明弧边下变形 | 轻拉按钮观察表面，检查图标跟随玻璃且点击区保持稳定。移动文字镜片再停住，检查形变和按住抬升能否分别复原 |
| [同一演示，04:49](https://developer.apple.com/videos/play/wwdc2025/219/?time=289) | 约 04:49.36 至 04:49.99 逐帧看加号展开。数量与加号一侧和购物袋一侧之间先出现细颈，约 04:49.69 断开，短暂的尖端约在 04:49.89 回圆 | C37 断开前中心宽度连续趋零。断开后两端各自回圆，反向时沿同一族轮廓接回 |
| [Build a UIKit app with the new design，24:12](https://developer.apple.com/videos/play/wwdc2025/284/?time=1452) | 24:30.5 起查看花叶上方的两个圆角块。约 24:31.6 接近后成为一片长玻璃，继续收成圆形。内部没有两道并排的亮边 | 移动时锚点不动，连接区域只画一条外边缘。菜单仍由独立按钮打开 |
| [Apple 控件特写，09.1–17 秒](https://www.apple.com/newsroom/videos/2025/autoplay/06/apple-introduces-a-delightful-and-elegant-new-software-design/apple-wwdc25-liquid-glass-details/large_2x.mp4#t=9.1) | 60 fps 原片中约 10.43 秒开关透出轨道，11.77 至 12.43 秒滑块边缘折弯轨道，13.1 秒恢复实色，约 16.43 秒分段镜片扫过文字 | C37 在同一位置比较水纹边缘和中心。C03–C05 保留各自的轨道、字形采样与提交时机 |

Apple 在 [SwiftUI 的容器示例](https://developer.apple.com/documentation/SwiftUI/Applying-Liquid-Glass-to-custom-views) 中用相邻距离组织形状，在 [Build a SwiftUI app with the new design](https://developer.apple.com/videos/play/wwdc2025/323/?time=1191) 中讨论共享玻璃区域。本项目将这种关系限定在一个显式注册的按钮对中。菜单、相邻卡片和表单内容不参与融合。

## 哪些地方可以透出细节

逐段看 [13:51 开始的两种材质对照](https://developer.apple.com/videos/play/wwdc2025/219/?time=831)。约 14:03 至 14:15，带文字的 Regular 界面背后仍有花朵的颜色，细小纹理变柔和。[14:16 起的 Clear 示例](https://developer.apple.com/videos/play/wwdc2025/219/?time=856)中，白色的播放、暂停图标下仍能看到移动画面的明暗交界。[14:40 附近](https://developer.apple.com/videos/play/wwdc2025/219/?time=880)又展示了局部压暗背景来托住白色控件。结合 Apple 的[材质指南](https://developer.apple.com/design/human-interface-guidelines/materials)，根据上层信息量和背景来选择通透程度。

- 照片上的 C37 只放两个高对比度图标。中心按半径轻微放大，靠近轮廓时增大偏移。默认染色下照片采样层的 CSS 不透明度为 90.5%，按住升至 96%。这两项数值描述项目中的图层权重，最终像素还受到高光和局部压暗的影响。
- 滚动栏保留柔化的内容轮廓和边缘折射。菜单、选择器继续散开背后的文字，透出大块颜色。内嵌的关闭和展开图标共用外层玻璃，不单独描边。C23 在精细指针下以左侧勾选直接选择，桌面没有标题栏。触控面板的两侧各预留至少 44 CSS px，收起一侧操作时标题仍在正中。参见[桌面菜单与单选](../design/menus.md)。
- 调节玻璃浓度时保持前景字形与命中区稳定。降低透明度和高对比度偏好优先于上述效果。

## 研究与取舍

- Blinn 的 [A Generalization of Algebraic Surface Drawing，图 2](https://www.microsoft.com/en-us/research/wp-content/uploads/1982/07/p235-blinn.pdf#page=3) 展示隐式曲面如何随间距拉长和断开。这里借鉴用单一等值线决定连通性的思路，圆端的位置和半径由按钮布局确定。
- Gourmel 等人的 [A Gradient-Based Implicit Blend](https://webhome.cs.uvic.ca/~blob/publications/TOG_gradient-blend-final.pdf) 讨论合并时的鼓包、隔空粘连与局部形状控制。这里把混合限制在两圆之间，外侧保留精确圆弧。梯度同时提供折射和高光方向。
- [Supporting cartoon animation techniques in direct manipulation graphical user interfaces](https://www.sciencedirect.com/science/article/pii/S0950584904001326) 讨论直接操作中的连续反馈和伸缩。[Animate with springs](https://developer.apple.com/videos/play/wwdc2023/10158/) 讨论中途改变目标与速度。手指按住时位移受阻，停住仍保留方向性伸缩，松手由弹簧接手。快速反向时不排队播放上一个动作。

## 当前的计算方法

下式是为等半径按钮设计的二维近似。所有参数均为项目自己的取值，未测量 Apple 的材质参数。计算在两圆心连线的局部坐标系中进行，原点位于中点。半径为 r，实际圆心距为 2a，p 是分离进度。直接拖动时由两圆心距离和抓取时的位置换算，滑块可独立指定 p。

```text
q(x) = abs(x)                          当 abs(x) ≥ k
q(x) = (x² + k²) / (2k)               当 abs(x) < k
F(x,y) = x² + y² + a² − r² − 2a q(x)
h² = r² − a(a − k)
```

取 F ≤ 0。两段 q 在 ±k 处的值和一阶导数相等。当 p 从 0 走到 0.66 时，k 从 a 缩至 a − r²/a，中点半宽的平方 h² 从 r² 降到零。随后让 k 按剩余进度的平方衰减至零，尖端回缩。单独圆面用 k = 0。外端直接画圆弧，短连接段用与圆弧和中线相切的二次曲线近似。共享轮廓只描边一次。详见[场与路径](../../packages/core/fusion.ts)和[坐标映射](../../packages/components/nav/nav-union-surface.ts)。

脱离后沿拉动方向伸长，垂直方向用倒数压缩，矩阵行列式为 1。自由端的伸长由位移和速度共同控制，幅度系数上限分别是 15% 和 4%。速度在停住时衰减，位移项持续到松手。重新靠近时形变逐渐消失，固定的「…」保持原位。松手恢复到最近一次显式设定的进度，包括滑块的中间值。

[局部折射](../../packages/components/nav/nav-union-glass.ts)只读取调用方提供的静态图片。按 cover 和百分比位置把源图裁到可见区域，保留最多 96,000 个源像素。每列预先求出 F 的水平分量和导数。每个输出像素用局部法线向内偏移，双线性采样原图。梯度趋零时偏移随之消失。输出每片最多 47,000 像素，静止端复用缓存。没有新增 WebGL 上下文。此路径允许装饰性图片边缘折回，不适用于阅读文字或视频。无图片、跨域不可读或超预算时保留 CSS 材质。低档、降低动态效果、降低透明度及高对比度模式停用图片取样和惯性。

## 可复验的检查

1. 运行 `pnpm build` 和 `node --test tests/fusion.test.mjs`。四组尺寸各取 501 个进度，检查接缝切线、中心连通性和有限路径。另验方向矩阵的面积。
2. 运行 `pnpm test:browser --case=fusion`。覆盖斜拖、推回、回弹中抓取、半程取消、失焦、禁用、RTL、降低动效和重置。用已知颜色标尺验证中心取样位置及两侧向内偏移。`VQ_CAPTURE=1` 可保留各个内核的画面。
3. 运行 `pnpm test:browser --case=pull` 与 `pnpm test:browser --case=mobile`。对照装饰层矩阵和原生按钮矩形，检查按住不动与 Esc。Chromium 触摸事件另测手势取消、拖开回弹、点按分合。
4. 运行 `node tools/fusion-profile.mjs`。每个场景沿相同轨迹往返四次，记录回调总耗时、间隔、像素读写、几何读取和档位。检查稳定按住与松手后是否停止绘制。原始记录在 `artifacts/liquid-drag/frames.json`。帧回调耗时不含完整的样式、合成和显示时延，CPU 降速也不能代表真机。
