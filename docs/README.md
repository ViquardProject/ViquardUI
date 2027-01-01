# ViquardUI 文档

[首页](../README.md) · [发行文件](https://github.com/ViquardProject/ViquardUI/releases) · [MIT 许可证](../LICENSE)

## 使用

| 目标 | 入口 |
| --- | --- |
| 打开离线示例 | [画廊操作](gallery/README.md) · [侧栏与搜索](gallery/navigation.md) · [12 个变体与 6 组联动](design/component-variants.md) |
| 查找组件 | [78 组示例与测试](implementation.md) · [源码索引](design/sources.md) · [组件行为](design/components.md) |
| 安装和配置 | [安装包与代码示例](usage.md) · [主题、文案与导出](design/configuration.md) · [配置文件](../viquard.config.json) |
| 组合控件 | [表单、面板与内容组件](design/extended.md) · [颜色选择与组合示例](design/compositions.md) |
| 试用完整场景 | [音乐资料库](gallery/music.md) · [文稿编辑](gallery/document.md) · [项目导航](gallery/project.md) · [尺寸与样式](gallery/variants.md) |

## 交互与渲染

| 主题 | 设计与实现 |
| --- | --- |
| 动画 | [动效与输入](design/motion.md) · [转场边界](design/transitions.md) · [深色与共享过渡](design/shared-motion.md) |
| 手势 | [拖动与接管](design/live-material.md) · [桌面反向操作](design/desktop-continuity.md) · [连续输入](design/gesture-pressure.md) |
| 控件 | [菜单](design/menus.md) · [输入与反馈](design/field-motion.md) · [选区与浮层收回](design/selection-motion.md) |
| 外观 | [材质与取样](design/materials.md) · [各组件的玻璃效果](design/glass-coverage.md) · [排版与轮廓](design/platform-type.md) · [移动端与桌面差异](design/ios27.md) |
| 实验 | [镜片光路](research/liquid-glass.md) · [玻璃与文字对比度](research/glass-contrast.md) · [拖动回弹](research/elastic-pull.md) · [轮廓融合](research/liquid-drag.md) · [曲线拟合](research/glass-curves.md) · [逐帧与像素对照](research/interaction-evidence.md) |

## 开发与验证

| 目标 | 入口 |
| --- | --- |
| 本地开发 | [安装工具、构建与预览](engineering/tools.md) · [包结构与生命周期](engineering/architecture.md) · [开发规范](engineering/standards.md) |
| 验证改动 | [测试与验收](verification.md) · [设备与性能预算](engineering/performance.md) · [压力诊断](engineering/pressure.md) |
| 提交与发布 | [分支、CI 与合并](engineering/github.md) · [验收清单](delivery.md) · [发行步骤](design/configuration.md#release) |

`packages/` 存放组件库源码，`apps/lab/` 装配画廊，`assets/studio/` 存放示例素材与图标许可。`spec/` 记录预算和依赖，`tests/` 存放测试，`tools/` 提供构建和验证脚本。根目录的 [index.html](../index.html) 由 `pnpm build` 生成。
