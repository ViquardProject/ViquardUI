# 液态玻璃与动画文件索引

[文档](../README.md) · [安装与调用](../usage.md) · [实现范围](../implementation.md) · [74 组组件规范](components.md)

每行给出优先阅读的文件，点击名称可跳转。组件列默认位于 packages/components，示例列位于 apps/lab。独立宿主与画廊共用光学绑定。

## 公共实现

- [帧调度](../../packages/dom/scheduler.ts) · [压力监控](../../packages/dom/pressure.ts) · [动态与透明度偏好](../../packages/dom/preferences.ts)
- [弹簧与形变](../../packages/core/geometry.ts) · [导航积分](../../packages/core/nav-motion.ts) · [几何](../../packages/tokens/geometry.ts) · [时间](../../packages/tokens/timing.ts)
- [锚点](../../packages/dom/anchor.ts) · [面积限制](../../packages/dom/surface.ts) · [显隐](../../packages/dom/presence.ts) · [转场](../../packages/dom/transitions.ts) · [行重排](../../packages/dom/rows.ts)
- [光学数据](../../packages/core/optics.ts) · [轨道](../../packages/dom/rail.ts) · [L2 绑定](../../packages/dom/optics.ts)

## 设计与组件

| 要查的内容 | 文件 |
| --- | --- |
| 材质、色散、光照和层次 | [materials.md](materials.md) · [platform-type.md](platform-type.md) · [ios27.md](ios27.md) |
| 手势、速度、反向、转场 | [motion.md](motion.md) · [transitions.md](transitions.md) · [selection-motion.md](selection-motion.md) · [field-motion.md](field-motion.md) |
| 控件分镜与导航 | [components.md](components.md) · [menus.md](menus.md) · [navigation.md](../gallery/navigation.md) |
| 架构目标、资源和档位 | [architecture.md](../engineering/architecture.md) · [performance.md](../engineering/performance.md) · [budgets.json](../../spec/budgets.json) · [quality.ts](../../packages/core/quality.ts) |
| 主题、公共动效与弹簧 | [theme.css](../../packages/tokens/theme.css) · [index.ts](../../packages/tokens/index.ts) · [adjust-motion.ts](../../packages/core/adjust-motion.ts) · [adjust.ts](../../packages/core/adjust.ts) · [nav.ts](../../packages/core/nav.ts) · [data.ts](../../packages/core/data.ts) |
| 基础外观、按压与高光 | [basic.css](../../packages/components/basic.css) · [basic.ts](../../packages/components/basic.ts) · [typography.css](../../packages/components/basic/typography.css) · [controls.css](../../packages/components/nav/controls.css) · [nav-variants.css](../../packages/components/nav/nav-variants.css) |
| 浮层、边缘、背景位移 | [material.css](../../packages/components/nav/material.css) · [nav-material.css](../../packages/components/nav/nav-material.css) · [nav-pane.css](../../packages/components/nav/nav-pane.css) · [surface.ts](../../packages/dom/surface.ts) · [pane-optics.ts](../../packages/components/nav/pane-optics.ts) · [nav-layers.css](../../packages/components/nav/nav-layers.css) |
| WebGL2、局部着色和接管 | [index.ts](../../packages/glass/index.ts) · [shader.ts](../../packages/glass/shader.ts) · [optical.ts](../../apps/lab/optical.ts) · [bridge.ts](../../apps/lab/bridge.ts) |
| 画廊偏好、降档及独立页 | [preferences.ts](../../apps/lab/preferences.ts) · [dock.ts](../../apps/lab/dock.ts) · [replay.ts](../../apps/lab/replay.ts) |
| 文字镜片演示、背景和抬升 | [lens.ts](../../apps/lab/lens.ts) · [curve.ts](../../apps/lab/curve.ts) · [lettering.ts](../../apps/lab/lettering.ts) · [reader.ts](../../apps/lab/reader.ts) · [lift.ts](../../apps/lab/lift.ts) · [travel.ts](../../apps/lab/travel.ts) · [point.ts](../../packages/dom/point.ts) · [hero.css](../../apps/lab/hero.css) |
| 画廊设置面板、场景和照片镜片 | [setting-glass.ts](../../apps/lab/setting-glass.ts) · [scenery.ts](../../apps/lab/scenery.ts) · [scenery.css](../../apps/lab/scenery.css) · [studio-var-glass.ts](../../apps/lab/studio-var-glass.ts) |
| 装配、样式入口和对外导出 | [build.mjs](../../tools/build.mjs) · [package.mjs](../../tools/package.mjs) · [boundaries.mjs](../../tools/boundaries.mjs) · [nav.css](../../packages/components/nav.css) · [data.css](../../packages/components/data.css) · [adjust.css](../../packages/components/adjust.css) |

## 新增变体与联动

[18 项演练](component-variants.md) · [切换、重置和中止会话](../../apps/lab/examples.ts) · [画廊样式](../../apps/lab/examples.css)

| 卡片 | 公共实现 | 画廊接线 |
| --- | --- | --- |
| 按钮、连调、展开搜索与补全 | [异步操作](../../packages/components/data.ts) · [步进](../../packages/components/basic/stepper.ts) · [checks.ts](../../packages/components/basic/checks.ts) · [搜索](../../packages/components/nav/nav-focus.ts) · [补全](../../packages/components/data/data-suggestions.ts) | [alt-controls.ts](../../apps/lab/alt-controls.ts) |
| 树、详情、菜单、确认和编辑面板 | [目录](../../packages/components/nav/nav-tree.ts) · [详情](../../packages/components/nav/nav-detail.ts) · [接力](../../packages/components/nav/nav-handoff.ts) · [确认](../../packages/components/nav/nav-confirm.ts) · [草稿](../../packages/components/nav/nav-sheet.ts) · [样式](../../packages/components/nav/nav-handoff.css) | [alt-layers.ts](../../apps/lab/alt-layers.ts) |
| 文件、进度、通知和权限 | [任务](../../packages/components/data/data-progress.ts) · [队列](../../packages/components/data/data-notices.ts) · [常驻提示](../../packages/components/data/data-recovery.ts) · [样式](../../packages/components/data/data-progress.css) | [alt-feedback.ts](../../apps/lab/alt-feedback.ts) |
| 虚拟列表、分页、分栏、排序和白板 | [列表](../../packages/components/data/data-collections.ts) · [分页](../../packages/components/data/data-pages.ts) · [分栏](../../packages/components/data/data-split.ts) · [拖动](../../packages/components/data/data-sort.ts) · [锚定](../../packages/components/data/data-board.ts) · [样式](../../packages/components/data/data-collections.css) | [列表与分栏](../../apps/lab/alt-collections.ts) · [白板](../../apps/lab/alt-collections-board.ts) |

## 从 74 组示例找行为与绘制逻辑

同一行列出共用实现。试验页只作装配或承载示例业务。这里的覆盖范围是源码追踪，并不表示逐个动作都完成人工观感验收。

| 组件 | 组件行为、动效和样式 | 示例入口 |
| --- | --- | --- |
| [C01](../../index.html#C01)、[C02](../../index.html#C02)、[C06](../../index.html#C06)、[C07](../../index.html#C07) 按钮、筛选、步进、选择框 | [basic.ts](../../packages/components/basic.ts) · [stepper.ts](../../packages/components/basic/stepper.ts) · [basic.css](../../packages/components/basic.css) | [basic.ts](../../apps/lab/basic.ts) |
| [C03](../../index.html#C03) 开关 | [adjust-select.ts](../../packages/components/adjust/adjust-select.ts) · [adjust-lens.ts](../../packages/components/adjust/adjust-lens.ts) · [adjust-optics.ts](../../packages/components/adjust/adjust-optics.ts) · [adjust.css](../../packages/components/adjust.css) | [adjust.ts](../../apps/lab/adjust.ts) |
| [C04](../../index.html#C04)、[C05](../../index.html#C05) 滑块和双端范围 | [adjust-range.ts](../../packages/components/adjust/adjust-range.ts) · [field-reset.ts](../../packages/components/shared/field-reset.ts) · [adjust-pointer.ts](../../packages/components/adjust/adjust-pointer.ts) · [adjust-lens.ts](../../packages/components/adjust/adjust-lens.ts) · [adjust-rail.css](../../packages/components/adjust/adjust-rail.css) | [adjust.ts](../../apps/lab/adjust.ts) |
| [C08](../../index.html#C08) 分段与字形折射 | [adjust-select.ts](../../packages/components/adjust/adjust-select.ts) · [adjust-glyphs.ts](../../packages/components/adjust/adjust-glyphs.ts) · [adjust-lens.ts](../../packages/components/adjust/adjust-lens.ts) · [adjust.css](../../packages/components/adjust.css) | [adjust.ts](../../apps/lab/adjust.ts) |
| [C09](../../index.html#C09) 标签页 | [nav-focus.ts](../../packages/components/nav/nav-focus.ts) · [transitions.ts](../../packages/dom/transitions.ts) · [nav-gesture.ts](../../packages/components/nav/nav-gesture.ts) · [nav-lens.ts](../../packages/components/nav/nav-lens.ts) · [nav-motion.ts](../../packages/core/nav-motion.ts) · [nav-dock.ts](../../packages/components/nav/nav-dock.ts) · [nav-tabs.css](../../packages/components/nav/nav-tabs.css) | [nav.ts](../../apps/lab/nav.ts) |
| [C10](../../index.html#C10) 底栏 | [nav-gesture.ts](../../packages/components/nav/nav-gesture.ts) · [nav-lens.ts](../../packages/components/nav/nav-lens.ts) · [nav-motion.ts](../../packages/core/nav-motion.ts) · [nav-dock.ts](../../packages/components/nav/nav-dock.ts) · [nav-lens.css](../../packages/components/nav/nav-lens.css) · [nav-dock.css](../../packages/components/nav/nav-dock.css) · [nav-focus.ts](../../packages/components/nav/nav-focus.ts) · [nav-refraction.ts](../../packages/components/nav/nav-refraction.ts) · [nav-rows.ts](../../packages/components/nav/nav-rows.ts) | [nav-bottom.ts](../../apps/lab/nav-bottom.ts) |
| [C11](../../index.html#C11) 顶栏与面包屑 | [nav-focus.ts](../../packages/components/nav/nav-focus.ts) · [nav-title.css](../../packages/components/nav/nav-title.css) · [nav-edge.css](../../packages/components/nav/nav-edge.css) · [nav-refraction.ts](../../packages/components/nav/nav-refraction.ts) | [nav.ts](../../apps/lab/nav.ts) |
| [C12](../../index.html#C12) 工具栏 | [nav-tools.ts](../../packages/components/nav/nav-tools.ts) · [nav-tools.css](../../packages/components/nav/nav-tools.css) · [nav-material.css](../../packages/components/nav/nav-material.css) | [nav.ts](../../apps/lab/nav.ts) |
| [C13](../../index.html#C13)、[C14](../../index.html#C14) 侧栏、抽屉与目录 | [nav-rail.ts](../../packages/components/nav/nav-rail.ts) · [nav-modal.ts](../../packages/components/nav/nav-modal.ts) · [nav-disclosure.ts](../../packages/components/nav/nav-disclosure.ts) · [nav-sidebar.css](../../packages/components/nav/nav-sidebar.css) | [nav.ts](../../apps/lab/nav.ts) |
| [C15](../../index.html#C15) 搜索 | [nav-focus.ts](../../packages/components/nav/nav-focus.ts) · [transitions.ts](../../packages/dom/transitions.ts) · [nav-material.css](../../packages/components/nav/nav-material.css) | [nav.ts](../../apps/lab/nav.ts) |
| [C16](../../index.html#C16) 迷你播放器 | [nav-focus.ts](../../packages/components/nav/nav-focus.ts) · [transitions.ts](../../packages/dom/transitions.ts) · [nav-reading.css](../../packages/components/nav/nav-reading.css) · [adjust-range.ts](../../packages/components/adjust/adjust-range.ts) | [nav-reading.ts](../../apps/lab/nav-reading.ts) |
| [C17](../../index.html#C17) 列表与详情 | [transitions.ts](../../packages/dom/transitions.ts) · [nav-reading.css](../../packages/components/nav/nav-reading.css) | [nav-reading.ts](../../apps/lab/nav-reading.ts) |
| [C18](../../index.html#C18) 滚动边缘 | [nav-refraction.ts](../../packages/components/nav/nav-refraction.ts) · [nav-refraction.css](../../packages/components/nav/nav-refraction.css) · [nav-edge.css](../../packages/components/nav/nav-edge.css) · [nav-focus.ts](../../packages/components/nav/nav-focus.ts) | [nav-reading.ts](../../apps/lab/nav-reading.ts) |
| [C19](../../index.html#C19) 级联菜单 | [nav-popup.ts](../../packages/components/nav/nav-popup.ts) · [nav-menu.ts](../../packages/components/nav/nav-menu.ts) · [nav-menu-trail.ts](../../packages/components/nav/nav-menu-trail.ts) · [nav-menu-columns.ts](../../packages/components/nav/nav-menu-columns.ts) · [nav-menu-directory.ts](../../packages/components/nav/nav-menu-directory.ts) · [nav-menu.css](../../packages/components/nav/nav-menu.css) | [nav-layers.ts](../../apps/lab/nav-layers.ts) |
| [C20](../../index.html#C20)、[C21](../../index.html#C21) 气泡与提示 | [nav-popup.ts](../../packages/components/nav/nav-popup.ts) · [presence.ts](../../packages/dom/presence.ts) · [nav-pane.css](../../packages/components/nav/nav-pane.css) | [nav-layers.ts](../../apps/lab/nav-layers.ts) |
| [C22](../../index.html#C22)、[C23](../../index.html#C23) 对话框与城市选择器 | [nav-popup.ts](../../packages/components/nav/nav-popup.ts) · [nav-modal.ts](../../packages/components/nav/nav-modal.ts) · [presence.ts](../../packages/dom/presence.ts) · [nav-layers.css](../../packages/components/nav/nav-layers.css) | [nav-layers.ts](../../apps/lab/nav-layers.ts) |
| [C24](../../index.html#C24)、[C25](../../index.html#C25) 输入、选择和补全 | [data-fields.ts](../../packages/components/data/data-fields.ts) · [data-select.ts](../../packages/components/data/data-select.ts) · [data-picker.ts](../../packages/components/data/data-picker.ts) · [field-control.ts](../../packages/components/shared/field-control.ts) · [field-value.ts](../../packages/components/shared/field-value.ts) · [data-picker.css](../../packages/components/data/data-picker.css) | [data-fields.ts](../../apps/lab/data-fields.ts) |
| [C26](../../index.html#C26) 日期与时间 | [data-calendar.ts](../../packages/components/data/data-calendar.ts) · [data-calendar-grid.ts](../../packages/components/data/data-calendar-grid.ts) · [data-calendar-motion.ts](../../packages/components/data/data-calendar-motion.ts) · [data-calendar.css](../../packages/components/data/data-calendar.css) | [data-fields.ts](../../apps/lab/data-fields.ts) |
| [C27](../../index.html#C27) 文件拖放 | [data-fields.ts](../../packages/components/data/data-fields.ts) · [data-light.css](../../packages/components/data/data-light.css) | [data-fields.ts](../../apps/lab/data-fields.ts) |
| [C28](../../index.html#C28)、[C29](../../index.html#C29)、[C30](../../index.html#C30)、[C31](../../index.html#C31) 进度、通知、恢复与选中行 | [data.ts](../../packages/components/data.ts) · [data.css](../../packages/components/data.css) · [data-light.css](../../packages/components/data/data-light.css) · [transitions.ts](../../packages/dom/transitions.ts) | [data-status.ts](../../apps/lab/data-status.ts) |
| [C32](../../index.html#C32) 表格和排序 | [data.css](../../packages/components/data.css) · [data-drag.ts](../../packages/components/data/data-drag.ts) · [data-navigation.ts](../../packages/components/data/data-navigation.ts) · [nav-refraction.ts](../../packages/components/nav/nav-refraction.ts) · [data-light.css](../../packages/components/data/data-light.css) | [data.ts](../../apps/lab/data.ts) |
| [C33](../../index.html#C33) 分页 | [data-pager.ts](../../packages/components/data/data-pager.ts) · [data-pager.css](../../packages/components/data/data-pager.css) | [data.ts](../../apps/lab/data.ts) |
| [C34](../../index.html#C34)、[C35](../../index.html#C35) 拆分与排序 | [data-drag.ts](../../packages/components/data/data-drag.ts) · [data-light.css](../../packages/components/data/data-light.css) | [data.ts](../../apps/lab/data.ts) |
| [C36](../../index.html#C36) 编辑器浮条 | [data-navigation.ts](../../packages/components/data/data-navigation.ts) · [presence.ts](../../packages/dom/presence.ts) · [data.css](../../packages/components/data.css) · [data-light.css](../../packages/components/data/data-light.css) | [data.ts](../../apps/lab/data.ts) |
| [C37](../../index.html#C37) 对话工具与菜单 | [fusion.ts](../../packages/core/fusion.ts) · [nav-union.ts](../../packages/components/nav/nav-union.ts) · [nav-union-surface.ts](../../packages/components/nav/nav-union-surface.ts) · [nav-union-glass.ts](../../packages/components/nav/nav-union-glass.ts) · [nav-union.css](../../packages/components/nav/nav-union.css) · [nav-pair.ts](../../packages/components/nav/nav-pair.ts) · [nav-pair-motion.ts](../../packages/components/nav/nav-pair-motion.ts) · [nav-pair.css](../../packages/components/nav/nav-pair.css) | [pair.ts](../../apps/lab/pair.ts) · [pair-actions.ts](../../apps/lab/pair-actions.ts) |
| [C38](../../index.html#C38) 验证码输入 | [fields.ts](../../packages/components/fields.ts) · [fields.css](../../packages/components/fields.css) | [演示](../../apps/lab/fields.ts) · [交互](../../tests/fields.browser.mjs) |
| [C39](../../index.html#C39) 标签输入 | [fields.ts](../../packages/components/fields.ts) · [fields.css](../../packages/components/fields.css) | [演示](../../apps/lab/fields.ts) · [交互](../../tests/fields.browser.mjs) |
| [C40](../../index.html#C40) 评分 | [fields.ts](../../packages/components/fields.ts) · [fields.css](../../packages/components/fields.css) | [演示](../../apps/lab/fields.ts) · [交互](../../tests/fields.browser.mjs) |
| [C41](../../index.html#C41) 颜色选择器 | [fields.ts](../../packages/components/fields.ts) · [fields.css](../../packages/components/fields.css) | [演示](../../apps/lab/fields.ts) · [交互](../../tests/fields.browser.mjs) |
| [C42](../../index.html#C42) 滚轮时间选择 | [fields.ts](../../packages/components/fields.ts) · [fields.css](../../packages/components/fields.css) | [演示](../../apps/lab/fields.ts) · [交互](../../tests/fields.browser.mjs) |
| [C43](../../index.html#C43) 多选筛选器 | [fields.ts](../../packages/components/fields.ts) · [fields.css](../../packages/components/fields.css) | [演示](../../apps/lab/fields.ts) · [交互](../../tests/fields.browser.mjs) |
| [C44](../../index.html#C44) 数值与单位 | [fields.ts](../../packages/components/fields.ts) · [fields.css](../../packages/components/fields.css) | [演示](../../apps/lab/fields.ts) · [交互](../../tests/fields.browser.mjs) |
| [C45](../../index.html#C45) 穿梭选择 | [fields.ts](../../packages/components/fields.ts) · [fields.css](../../packages/components/fields.css) | [演示](../../apps/lab/fields.ts) · [交互](../../tests/fields.browser.mjs) |
| [C46](../../index.html#C46) 预约时段 | [fields.ts](../../packages/components/fields.ts) · [fields.css](../../packages/components/fields.css) | [演示](../../apps/lab/fields.ts) · [交互](../../tests/fields.browser.mjs) |
| [C47](../../index.html#C47) 头像组与成员 | [fields.ts](../../packages/components/fields.ts) · [fields.css](../../packages/components/fields.css) | [演示](../../apps/lab/fields.ts) · [交互](../../tests/fields.browser.mjs) |
| [C48](../../index.html#C48) 地址级联选择 | [fields.ts](../../packages/components/fields.ts) · [fields.css](../../packages/components/fields.css) | [演示](../../apps/lab/fields.ts) · [交互](../../tests/fields.browser.mjs) |
| [C49](../../index.html#C49) 密码强度 | [fields.ts](../../packages/components/fields.ts) · [fields.css](../../packages/components/fields.css) | [演示](../../apps/lab/fields.ts) · [交互](../../tests/fields.browser.mjs) |
| [C50](../../index.html#C50) 可拖动底部面板 | [surfaces.ts](../../packages/components/surfaces.ts) · [surfaces.css](../../packages/components/surfaces.css) | [演示](../../apps/lab/surfaces.ts) · [交互](../../tests/surfaces.browser.mjs) |
| [C51](../../index.html#C51) 操作表 | [surfaces.ts](../../packages/components/surfaces.ts) · [surfaces.css](../../packages/components/surfaces.css) | [演示](../../apps/lab/surfaces.ts) · [交互](../../tests/surfaces.browser.mjs) |
| [C52](../../index.html#C52) 命令面板 | [surfaces.ts](../../packages/components/surfaces.ts) · [surfaces.css](../../packages/components/surfaces.css) | [演示](../../apps/lab/surfaces.ts) · [交互](../../tests/surfaces.browser.mjs) |
| [C53](../../index.html#C53) 分享面板 | [surfaces.ts](../../packages/components/surfaces.ts) · [surfaces.css](../../packages/components/surfaces.css) | [演示](../../apps/lab/surfaces.ts) · [交互](../../tests/surfaces.browser.mjs) |
| [C54](../../index.html#C54) 通知中心 | [surfaces.ts](../../packages/components/surfaces.ts) · [surfaces.css](../../packages/components/surfaces.css) | [演示](../../apps/lab/surfaces.ts) · [交互](../../tests/surfaces.browser.mjs) |
| [C55](../../index.html#C55) 多步向导 | [surfaces.ts](../../packages/components/surfaces.ts) · [surfaces.css](../../packages/components/surfaces.css) | [演示](../../apps/lab/surfaces.ts) · [交互](../../tests/surfaces.browser.mjs) |
| [C56](../../index.html#C56) 轮播 | [surfaces.ts](../../packages/components/surfaces.ts) · [surfaces.css](../../packages/components/surfaces.css) | [演示](../../apps/lab/surfaces.ts) · [交互](../../tests/surfaces.browser.mjs) |
| [C57](../../index.html#C57) 悬浮快捷按钮 | [surfaces.ts](../../packages/components/surfaces.ts) · [surfaces.css](../../packages/components/surfaces.css) | [演示](../../apps/lab/surfaces.ts) · [交互](../../tests/surfaces.browser.mjs) |
| [C58](../../index.html#C58) 浮动工具坞 | [surfaces.ts](../../packages/components/surfaces.ts) · [surfaces.css](../../packages/components/surfaces.css) | [演示](../../apps/lab/surfaces.ts) · [交互](../../tests/surfaces.browser.mjs) |
| [C59](../../index.html#C59) 图片预览 | [surfaces.ts](../../packages/components/surfaces.ts) · [surfaces.css](../../packages/components/surfaces.css) | [演示](../../apps/lab/surfaces.ts) · [交互](../../tests/surfaces.browser.mjs) |
| [C60](../../index.html#C60) 手风琴 | [surfaces.ts](../../packages/components/surfaces.ts) · [surfaces.css](../../packages/components/surfaces.css) | [演示](../../apps/lab/surfaces.ts) · [交互](../../tests/surfaces.browser.mjs) |
| [C61](../../index.html#C61) 侧边检查器 | [surfaces.ts](../../packages/components/surfaces.ts) · [surfaces.css](../../packages/components/surfaces.css) | [演示](../../apps/lab/surfaces.ts) · [交互](../../tests/surfaces.browser.mjs) |
| [C62](../../index.html#C62) 可折叠侧栏 | [collection.ts](../../packages/components/collection.ts) · [collection.css](../../packages/components/collection.css) | [演示](../../apps/lab/collection.ts) · [交互](../../tests/collection.browser.mjs) |
| [C63](../../index.html#C63) 通知徽标 | [collection.ts](../../packages/components/collection.ts) · [collection.css](../../packages/components/collection.css) | [演示](../../apps/lab/collection.ts) · [交互](../../tests/collection.browser.mjs) |
| [C64](../../index.html#C64) 时间线 | [collection.ts](../../packages/components/collection.ts) · [collection.css](../../packages/components/collection.css) | [演示](../../apps/lab/collection.ts) · [交互](../../tests/collection.browser.mjs) |
| [C65](../../index.html#C65) 树形选择 | [collection.ts](../../packages/components/collection.ts) · [collection.css](../../packages/components/collection.css) | [演示](../../apps/lab/collection.ts) · [交互](../../tests/collection.browser.mjs) |
| [C66](../../index.html#C66) 对话输入 | [collection.ts](../../packages/components/collection.ts) · [collection.css](../../packages/components/collection.css) | [演示](../../apps/lab/collection.ts) · [交互](../../tests/collection.browser.mjs) |
| [C67](../../index.html#C67) 旋钮 | [collection.ts](../../packages/components/collection.ts) · [collection.css](../../packages/components/collection.css) | [演示](../../apps/lab/collection.ts) · [交互](../../tests/collection.browser.mjs) |
| [C68](../../index.html#C68) 趋势图 | [collection.ts](../../packages/components/collection.ts) · [collection.css](../../packages/components/collection.css) | [演示](../../apps/lab/collection.ts) · [交互](../../tests/collection.browser.mjs) |
| [C69](../../index.html#C69) 倒计时 | [collection.ts](../../packages/components/collection.ts) · [collection.css](../../packages/components/collection.css) | [演示](../../apps/lab/collection.ts) · [交互](../../tests/collection.browser.mjs) |
| [C70](../../index.html#C70) 代码块 | [collection.ts](../../packages/components/collection.ts) · [collection.css](../../packages/components/collection.css) | [演示](../../apps/lab/collection.ts) · [交互](../../tests/collection.browser.mjs) |
| [C71](../../index.html#C71) 图片对比 | [collection.ts](../../packages/components/collection.ts) · [collection.css](../../packages/components/collection.css) | [演示](../../apps/lab/collection.ts) · [交互](../../tests/collection.browser.mjs) |
| [C72](../../index.html#C72) 操作引导 | [collection.ts](../../packages/components/collection.ts) · [collection.css](../../packages/components/collection.css) | [演示](../../apps/lab/collection.ts) · [交互](../../tests/collection.browser.mjs) |
| [C73](../../index.html#C73) 文字配色对比度 | [contrast.ts](../../packages/components/nav/contrast.ts) · [color.ts](../../packages/components/shared/color.ts) | [utilities.ts](../../apps/lab/utilities.ts) · [utilities](../../tests/utilities.browser.mjs) |
| [C74](../../index.html#C74) 每周重复 | [data-week.ts](../../packages/components/data/data-week.ts) · [disabled.ts](../../packages/components/shared/disabled.ts) · [data-week.css](../../packages/components/data/data-week.css) | [utilities.ts](../../apps/lab/utilities.ts) · [utilities](../../tests/utilities.browser.mjs) |

<a id="studio-tests"></a>
## 共用能力与应用场景

| 设计 | 入口与复用 | 验证 |
| --- | --- | --- |
| [颜色与色样](compositions.md#color) | [controls.ts](../../packages/components/nav/controls.ts) · [controls.css](../../packages/components/nav/controls.css) · [field-control.ts](../../packages/components/shared/field-control.ts) · [field-value.ts](../../packages/components/shared/field-value.ts) · [palette.ts](../../apps/lab/palette.ts) | [复用与表单](../../tests/studio-reuse.browser.mjs) |
| [音乐资料库](../gallery/music.md) | [场景](../../apps/lab/studio-music.ts) · [播放控制](../../apps/lab/studio-music-controls.ts) · [本地时钟](../../apps/lab/studio-audio.ts) | [音乐](../../tests/studio-music.browser.mjs) |
| [文稿编辑](../gallery/document.md) | [文稿](../../apps/lab/studio-document.ts) · [检查器](../../apps/lab/studio-doc-panel.ts) · [模板](../../apps/lab/studio-doc-templates.ts) | [文稿](../../tests/studio-document.browser.mjs) |
| [项目导航](../gallery/project.md) | [项目](../../apps/lab/studio-project.ts) · [编辑器](../../apps/lab/studio-proj-editor.ts) · [标签状态](../../apps/lab/studio-proj-model.ts) | [项目](../../tests/studio-project.browser.mjs) |
| [尺寸与样式](../gallery/variants.md) | [控件](../../apps/lab/studio-var-view.ts) · [场景工具](../../apps/lab/studio-parts.ts) | [尺寸](../../tests/studio-variants.browser.mjs) · [玻璃](../../tests/studio-var-glass.browser.mjs) |

## 验证入口

- [基础操作](../../tests/basic.browser.mjs) · [调节](../../tests/adjust.browser.mjs) · [导航](../../tests/nav.browser.mjs) · [反向](../../tests/nav-interruptions.mjs) · [选区光学](../../tests/nav-optics.mjs) · [平台差异](../../tests/platform.browser.mjs)
- [表单与内容](../../tests/data.browser.mjs) · [数据交互](../../tests/data-interactions.browser.mjs) · [分页](../../tests/pager.browser.mjs) · [场景切换](../../tests/studio-gallery.browser.mjs)

| 问题 | 自动测试 |
| --- | --- |
| 独立安装、连续性与预算 | [consumer.browser.mjs](../../tests/consumer.browser.mjs) · [continuity.browser.mjs](../../tests/continuity.browser.mjs) · [runtime.test.mjs](../../tests/runtime.test.mjs) |
| 中断与时序 | [spring.test.mjs](../../tests/spring.test.mjs) · [interrupt.browser.mjs](../../tests/interrupt.browser.mjs) · [timing.browser.mjs](../../tests/timing.browser.mjs) · [return-motion.browser.mjs](../../tests/return-motion.browser.mjs) · [transitions.browser.mjs](../../tests/transitions.browser.mjs) |
| 轨道与字稿 | [adjust.browser.mjs](../../tests/adjust.browser.mjs) · [color-adjust.browser.mjs](../../tests/color-adjust.browser.mjs) · [volume.browser.mjs](../../tests/volume.browser.mjs) · [dock.browser.mjs](../../tests/dock.browser.mjs) · [lettering.browser.mjs](../../tests/lettering.browser.mjs) · [optics.browser.mjs](../../tests/optics.browser.mjs) |
| 玻璃与滚动 | [glass-polish.browser.mjs](../../tests/glass-polish.browser.mjs) · [scroll-glass.browser.mjs](../../tests/scroll-glass.browser.mjs) · [scroll-refraction.browser.mjs](../../tests/scroll-refraction.browser.mjs) · [studio-var-glass.browser.mjs](../../tests/studio-var-glass.browser.mjs) |
| 导航与浮层 | [sidebar.browser.mjs](../../tests/sidebar.browser.mjs) · [gallery-nav.browser.mjs](../../tests/gallery-nav.browser.mjs) · [menu-depth.browser.mjs](../../tests/menu-depth.browser.mjs) · [layers.browser.mjs](../../tests/layers.browser.mjs) · [picker.browser.mjs](../../tests/picker.browser.mjs) · [calendar.browser.mjs](../../tests/calendar.browser.mjs) |
| 融合、移动与辅助功能 | [fusion.test.mjs](../../tests/fusion.test.mjs) · [fusion.browser.mjs](../../tests/fusion.browser.mjs) · [pull.browser.mjs](../../tests/pull.browser.mjs) · [union.browser.mjs](../../tests/union.browser.mjs) · [union-actions.browser.mjs](../../tests/union-actions.browser.mjs) · [mobile.browser.mjs](../../tests/mobile.browser.mjs) · [accessibility.browser.mjs](../../tests/accessibility.browser.mjs) |
