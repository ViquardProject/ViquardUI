# 自定义与发行检查

[文档](../README.md)

## 在画廊里调整

在任意卡片点编辑图标，修改控件文字或附注。切换到变体、联动后可单独编辑，卡片的重置只重置交互状态。要清除文案，点「恢复原文」后点「完成」。在「显示设置」里选择「导出配置」，将下载的文件替换仓库根目录的 [viquard.config.json](../../viquard.config.json)，再运行 `pnpm build`。离线 HTML 内嵌同一份配置，不需要请求额外的 JSON 文件。

导出包含所选主题、强调色、请求的材质档位、光学保持开关、玻璃浓度以及主动编辑的文案。表单的当前输入、验证码、文件、滚动位置、系统辅助偏好和编辑器草稿不进入导出。导出的文案会随构建进入 HTML，公开发布前请检查其中是否包含私人信息。

```json
{
  "version": 1,
  "theme": "system",
  "palette": "system",
  "tier": "auto",
  "holdOptics": true,
  "navigation": "compact",
  "tint": 50,
  "tokens": { "panel-radius": 20, "body": 16 },
  "light": { "accent": "#1259b4" },
  "dark": { "accent": "#89c1ff" },
  "components": {
    "C01": { "copy": { "添加": "新建", "": "项目操作" } },
    "C33": { "variant": { "第 {n} 页": "Page {n}" } },
    "C61": { "tokens": { "field-radius": 12 }, "copy": { "圆角": "半径" } }
  }
}
```

## 配置范围

| 字段 | 含义 |
| --- | --- |
| version | 当前格式为 1。未知字段和未知画廊编号会中止构建并给出路径 |
| theme、palette | 主题选 system、light、dark。画廊配色选 system、blue、green、orange、rose、violet。查询参数 theme、accent 可临时替换 |
| tier、holdOptics | auto 在常规入口启动 L1，离线增强入口启动 L2。也可选 L0、L1、L2。默认开启「保持玻璃档位」，L1 和 L2 均保持所选档位与光学细节。关闭后允许按负载简化与降档。系统辅助模式和光学不可用时保留降级路径 |
| navigation、tint | compact 为默认，wide 切换导航的尺寸、拉伸与抬升比例。浓度为 0 到 100 的整数 |
| tokens、light、dark | 同一作用域先使用 tokens，再合入当前明暗主题。组件局部设置覆盖继承值。高对比度优先于自定义颜色 |
| components | 画廊按 C01 至 C78 编号。每项可设置 tokens、light、dark、copy、variant。空字符串键代表附注。保留原文中的占位符，按完整原文匹配。构建时输出 dist/components.json |
| copy、variant | 分别对应基础和替代示例中的可编辑文案。应用自有的数据、资源、事件逻辑和演示业务生成的状态句仍由宿主提供。更新上游原文时需同步检查翻译键 |

所有选项和范围见 [类型与校验](../../packages/tokens/config.ts)。颜色接受十六进制六位或八位，字体使用逗号分隔的无引号名称，字号按 16px 基准换算 rem，圆角为 px，字距为 em，行高与透明度为数值。自定义文字长度、背景反差和不同字体仍需在实际产品中检查。尺寸和材质只影响使用该变量的部位，手势阈值、物理曲线和渲染预算由组件实现维护。

## 为单个组件应用主题

```ts
import '@viquard/ui/style.css'
import { applyDesign, parseDesign } from '@viquard/ui/config'
import { bindSurface, surfaceMarkup } from '@viquard/ui/components/surfaces'

const design = parseDesign({ version: 1, components: {
  PhotoActions: { tokens: { accent: '#1259b4' } }
}})
const host = document.querySelector<HTMLElement>('main')!
const scope = new AbortController()
host.dataset.vqComponent = 'PhotoActions'
host.innerHTML = surfaceMarkup({
  kind: 'actions', label: '相册', items: [{ label: '收藏', value: 'star' }]
}, { open: '打开{label}操作表', cancel: '取消' })
applyDesign(host, design, scope.signal)
bindSurface(host, scope.signal)
// 页面卸载时调用 scope.abort()
```

宿主可以向 parseDesign 传入第二个参数 Set 限定自有组件名。applyDesign 绑定根节点和当前已标记的后代，观察主题与辅助设置，返回清理函数。新增节点后再次调用即可。同一根节点上的新绑定会先清理旧绑定。整页主题可传 document.documentElement。宿主自己选择可用的光学引擎、档位和文案来源，画廊的配色预设和示例翻译由应用层负责。各组件工厂接受数据与标签，写入用户内容时请使用工厂提供的转义路径。

<a id="release"></a>
## 打包与发布

1. 候选期在 package.json 的 `version` 填写候选版本，`stableVersion` 指向可下载的正式版。正式发布时更新首页和下载链接，移除 `stableVersion`。使用 package.json 指定的 Node 与 pnpm 版本。运行 `pnpm install --frozen-lockfile --ignore-scripts` 和 `pnpm release:pack`。后者依次运行边界检查、构建、契约测试、离线安装验证与打包。
2. 候选文件在 `artifacts/release/v<版本>/`，含离线组件页、玻璃体验页、目录、配置、本地安装包、[MIT 许可证](../../LICENSE) 和 SHA256SUMS。两个离线页面都内嵌项目许可和 Phosphor 图标的原始许可。在该目录执行 `sha256sum -c SHA256SUMS`。安装方法见[组件包用法](../usage.md)。
3. 依照 [仓库合并流程](../engineering/github.md) 核对两个必需状态。在合并后的提交重建，核对版本、校验和及发行说明，再将该提交作为 GitHub Release 的标签目标。带 rc 的版本使用预发行标记。打包不会自动打标签或上传，包保留 `private: true` 以防误发到 npm。
4. 自动化不能代替 iPhone、iPad 和 Mac 真机检查。发行说明应区分已跑的浏览器、模拟触控、真实硬件和仍待确认的表现。需要撤回时可切回已验证的安装包或上一版标签，配置回滚与包版本一起进行。
