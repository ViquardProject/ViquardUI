# 连续输入、画质与原生画面

[示例操作](component-variants.md) · [画廊](../../index.html) · [独立用例](../../tests/variant-pressure.mjs) · [画质历史](../../tests/tier-history.mjs)

## 四轮复测

安装项目依赖及对应 Playwright 浏览器后运行以下命令。指定单个引擎时，可在第二条命令末尾加 `chromium`、`firefox` 或 `webkit`。

```sh
pnpm build
pnpm test:pressure
```

四轮按引擎串行执行。每项重新打开完整的 37 组画廊，切到对应变体。每轮包括下表的四条路径。记录浏览器和版本、视口、设备像素比、合成方式以及是否有硬件加速。实机还要记录刷新率和辅助显示状态。

| 组件 | 操作 | 额外功能回归 |
| --- | --- | --- |
| `C35` | 抓握把滚过九行以上，Esc 撤销。再次抓取，外层修正 4 像素后立即反向，移回中部释放，再用键盘上移 | [集合](../../tests/collection-variants.browser.mjs)另从倒数第二行偏心抓取，检查末尾夹紧、反向三帧的抓点和跨多行投放 |
| `C17` | 交替选择两份笔记后返回，失败重试，切窄屏，删除原行后返回 | [导航与弹层](../../tests/layer-variants.browser.mjs)检查滚动归属、还焦和旧请求隔离 |
| `C23` | 半高上拉、反向、取消，重新抓取并连续换向，松手展开，再收回 | [导航与弹层](../../tests/layer-variants.browser.mjs)另把 CSS 过渡停在 24% 重新按住，检查抓取瞬间位移、字段和三条边 |
| `C31` | 连续多选、筛选和失败恢复，End 后 Home，再删除、还焦 | [画廊](../../tests/example-gallery.browser.mjs)记录私有滚动和内部文字变化时的工具栏重绘次数，并以公开标题及布局变化作为对照 |

`Gesture complete` 记录操作断言完成。`Tier history` 记录档位、手动切档、警告和曾经启用的细节简化。只有两种检查都通过才输出 `PASS`。自动降档、临时简化、光学失败或操作失败都使进程返回非零。诊断用截图、动画暂停、浏览器跟踪和切换图形后端的实验分别统计。

默认开启「保持玻璃档位」，压力计时与自动降档均关闭。取消保持后，按 [budgets.json](../../spec/budgets.json) 启用负载保护。单帧连续输入达到刷新周期的三倍会触发基础档。连续窗口内多次超过 1.5 个周期会先要求简化，持续过载仍会降档。上帧脚本表示共享队列回调的墙钟耗时。浏览器在回调中等待上一帧提交也会计入该值。仅靠它无法分清脚本计算、渲染线程等待和跨进程调度。

## 绘制与输入

- [C35](../../packages/components/data/data-sort.ts) 在一帧内读取最近的指针位置。反向时不再沿用上一帧的滚动方向。标准等高列表在边缘由 sticky 维持抓点，样式不适用时仍以实际滚动量投影。只移动跨过的邻行。短距离投放时先量取所有移动行的可见位置，在同一次 DOM 更新里撤销预览并插入真实行，再计算剩余位移。提前清除预览会让已经让开的行在松手首帧退回一行。用 [画廊回归](../../tests/example-gallery.browser.mjs) 同时检查被抓取行和三个邻行。恢复滚动前先读取抓起行的屏幕位置，再从这个位置回到插槽。校验抓点要减去实际按下偏移，不假定指尖落在握把中心。
- [C17](../../packages/components/nav/nav-detail.ts) 由容器决定并列或单列。返回时恢复列表的滚动量，避免外壳成为额外滚动区。失效请求不能改写当前正文。
- [C23](../../packages/components/nav/nav-detent.ts) 面板位移与裁切共用一条曲线。按住动画中的手柄时从可见位置重新投影。选择停靠点采用最后一次输入，动画从上一帧已绘制的位置继续。取消和丢失捕获也会回到已有停靠点。移动时不重复编码不可见的静态投影，停定后再按可见范围更新。文字与可点区域不随玻璃伸缩。
- [C31](../../packages/components/data/data-collections.ts) 用稳定键保存数据。当首尾跳转正好替换整个可见窗口时，保留原有列表节点并更新内容、选择和辅助功能属性。键盘跳转同步还焦，随后相同窗口的滚动事件无需重复绘制。
- [工具栏背景](../../apps/lab/setting-watch.ts) 只需要私有变体外部的公开标题和几何边界。内部内容变化不触发背景重采样，尺寸变化、公开内容变化和页面滚动仍会刷新。

## 原生样本

[原生面板示例](https://github.com/software-mansion/react-native-screens/issues/3920) 的 [4.24.0 版 UIKit 接入源码](https://raw.githubusercontent.com/software-mansion/react-native-screens/4.24.0/ios/RNSScreen.mm) 第 987 到 996 行 使用系统 `UISheetPresentationController`。维护者在[两段录屏](https://github.com/software-mansion/react-native-screens/issues/3920#issuecomment-4304068050)中对照 iOS 18 和 26。按悬浮外观推断[本段](https://github.com/user-attachments/assets/08e4130a-4a62-428d-b8e9-7112618958fc)为新版。1206 × 2622 录屏中，半高和全高的顶边约为 1380 与 185 像素，单侧边距由 24 变到 0。F18 顶边到 171，F55–57 回到 1394，两个方向的越界均约占行程 1.17%。F152 起的短距离回位未见显著越界。网页以此选择长行程轻微回弹和短行程平缓收敛。时长与弹簧参数是网页实现值。

[OneBusAway 的重排演示](https://github.com/OneBusAway/onebusaway-ios/issues/922) 使用 UIKit 表格控件。[修复后录屏](https://github.com/user-attachments/assets/46d23e48-1880-4a9e-83c4-69e9b88f5dc5)中，F208 至 F221 文字中心约从 304 到 284 像素，历时约 210 毫秒。邻行让位，抓起的行只有一层，握把和文字保持原比例。沿用翻页弹簧时，约 80 毫秒就会越过目标。仅在长列表中把移动曲线改为 `cubic-bezier(.22,.08,.44,1)`，保留原有的 210 毫秒时长。按 F208 至 F221 的显示时间和文字中心拟合，录屏上不到 1 像素的误差只代表这条轨迹。实际网页另用 [落位回归](../../tests/example-gallery.browser.mjs) 检查真实行在 0、50、100、150、200、210 毫秒的位移。

这两组视频由第三方开发者录制，列表录屏未标精确系统版本。录屏没有触点或原始速度。按显示时间戳核对轮廓和可见回落，无法判断所有反向是否由手指主动发起，或从单色背景反推折射率。Linux WebKitGTK 验证不能代替 iOS 设备上的 Safari。
