# C38–C78 表单、面板与内容组件

[文档](../README.md)

## 文案与实例

`fieldMarkup`、`surfaceMarkup`、`collectionMarkup` 的第二个参数是实例的纯文字词典。可从 `@viquard/ui/components/copy` 导入类型 `Copy`。省略词典时，组件仅使用调用者提供的名称、数据和数值。请为图标按钮、输入框和动态状态提供有意义的名称。完整示例可查看[表单文案](../../apps/lab/fields-copy.ts)、[面板文案](../../apps/lab/surfaces-copy.ts)、[内容文案](../../apps/lab/collection-copy.ts)。每个实例只接收本类型使用的条目。

画廊的铅笔使用示例初始值创建编辑器，支持纯文字和附注。动态模板要保留花括号变量。提交后只重建当前实例，编辑前的临时操作会重置。页面刷新会清除自定义文案。

## 输入与选择组件 C38–C49

从 `@viquard/ui/components/fields` 导入 `fieldMarkup`、`bindFields` 及类型 `FieldOptions`、`VisitDay`、`Unit`、`Member` 和 `Regions`。使用完整样式表 `@viquard/ui/style.css`。各控件外层默认应用 `vq-crystal` 玻璃面板，接受页面的主题、透明度、对比度和动效偏好。

## 接入表单

```ts
import '@viquard/ui/style.css'
import { fieldMarkup, bindFields, type FieldOptions } from '@viquard/ui/components/fields'

const fields: FieldOptions[] = [
  { kind: 'time', label: '抵达时间', name: 'start', time: '09:30', step: 5 },
  { kind: 'filters', label: '出行方式', name: 'travel',
    items: ['步行', '单车', '公共交通'], selected: ['单车'] }
]

export function setup(form: HTMLFormElement) {
  const controller = new AbortController()
  const time = { hours:'时', minutes:'分', hour:'{value} 时', minute:'{value} 分', value:'{value}' }
  const filters = { clear:'清空', count:'已选 {count} 项', empty:'不限' }
  const html = fields.map(o => fieldMarkup(o, o.kind==='time' ? time : filters))
  form.insertAdjacentHTML('beforeend', html.join(''))
  bindFields(form, controller.signal)
  return () => controller.abort()
}
```

`fieldMarkup` 返回 HTML，可在服务端执行。客户端将字段本身或其容器传给 `bindFields`。首次挂载时自动建立表单值，不发送变更事件。同一节点重复调用不会叠加事件。卸载前执行返回的清理函数，解除输入、指针、表单重置等监听。

所有选项均要求 `label`，提供 `name` 后可由 `new FormData(form)` 读取。复合控件使用隐藏字段提交，只在确认值发生变化后派发可冒泡的 `input` 和 `change`。监听表单时按目标字段的 `name` 区分内部编辑事件。验证码和密码由原生输入框提交。调用 `form.reset()` 后在下一次微任务中恢复初始状态。

| 编号 | 控件与 kind | 主要设置 | 提交格式 |
|---|---|---|---|
| `C38` | 验证码输入 `code` | `length` 取 4、5 或 6，默认 6 | 数字字符串，保留开头的零 |
| `C39` | 标签输入 `tags` | `tags` 初始数组，`limit` 默认 8 | JSON 字符串数组 |
| `C40` | 评分 `rating` | `rating` 取 0 至 5，0 表示未评 | 1 至 5 或空字符串 |
| `C41` | 颜色选择器 `color` | `colors` 色板，`value` 可选，均为六位十六进制颜色 | 小写 `#rrggbb` |
| `C42` | 滚轮时间选择 `time` | `time` 须与分钟步长 `step` 对齐，支持 1、5、10、15、30 | 24 小时制 `HH:mm` |
| `C43` | 多选筛选器 `filters` | `items` 选项，`selected` 预选项 | 按原选项顺序的 JSON 字符串数组 |
| `C44` | 数值与单位 `unit` | `amount` 按首个单位给出，`units` 含名称 `label` 和正换算系数 `factor` | 数值乘以系数所得的基准量，空输入提交空字符串 |
| `C45` | 穿梭选择 `transfer` | `items` 选项，`selected` 预选项 | 按原选项顺序的 JSON 字符串数组 |
| `C46` | 预约时段 `slots` | `days` 内每项指定 `day`、`times` 及可选的 `unavailable` | 日期标签和时段，中间一个空格，未选为空 |
| `C47` | 头像组与成员 `members` | `members` 含姓名 `name`、角色 `role` | 当前姓名 |
| `C48` | 地址级联选择 `address` | `regions` 按省、市两层对象映射到区县数组 | 包含省、市、区县三个名称的 JSON 数组 |
| `C49` | 密码强度 `password` | 不接收初始密码 | 原生输入值，评分不提交 |

## 操作和数据边界

- 验证码支持粘贴、全角数字、系统一次性验证码填充。标签输入支持回车或逗号确认，空框退格移除末项。批量粘贴可分隔多项，传入数组中的每个标签会保留原有标点。
- 颜色支持预设色板、饱和度与明度调色区、色相条、HSB 数值及六位 HEX 输入。逐字输入时先在面板中预览，失焦、按 Enter 或点「完成」提交有效值。完整粘贴有效颜色时直接生效。输入亮度 105 或八位 HEX 不会提交中途经过的有效前缀。Esc 放弃草稿，点原色可还原打开面板时的颜色。
- 滚轮先聚焦再滚动，亦可点相邻值、拖动或用方向键。拖动释放时提交，取消手势时回到原值。
- 单选组支持方向键、Home、End，跳过禁用项。切换预约日期会保留仍可用的时段。地址上级变更后，下级回到首个可选项。
- 画廊仅使用本地示例数据。接入应用时传入实际地址、人员、预约时段，并在服务端再次核验时段和验证码。密码反馈只根据字符种类和长度在本地估算，不能替代正式密码策略。请使用虚构值体验演示。

## 浮层、浏览与导航组件 C50–C61

在画廊中使用编号定位示例。各卡片顶部的重置按钮可以恢复初始数据。六个模态面板共用原生 dialog，支持 Esc、点空白处和显式关闭，退出后焦点回到触发按钮。命令面板选择重命名后会把焦点交给编辑框。

| 编号 | kind | 交互 |
|---|---|---|
| `C50` 可拖动底部面板 | sheet | 上拉把手展开，向下拖回紧凑状态，再下拉关闭。也可点击把手或按上下方向键。 |
| `C51` 操作表 | actions | 选择收藏、创建副本或归档。示例数据只保存在当前卡片。 |
| `C52` 命令面板 | commands | 触发按钮有焦点时按 ⌘K 或 Ctrl+K，输入关键词筛选，方向键移动，回车执行。 |
| `C53` 分享面板 | share | 复制分享文字或保存文本。剪贴板不可用时自动选中文本，可手动复制。 |
| `C54` 通知中心 | notifications | 展开单条通知将它标记为已读，支持一次全部标记。 |
| `C55` 多步向导 | wizard | 每步选择一项，后退保留选择，完成后查看汇总或重新开始。 |
| `C56` 轮播 | carousel | 在图像上横滑、点前后按钮，或用方向键、Home、End 翻页。 |
| `C57` 悬浮快捷按钮 | dial | 展开后独立切换收藏、标记和置顶，焦点离开或 Esc 时折叠。 |
| `C58` 浮动工具坞 | dock | 单行布局下按住镜片横拖，松手选中最近项，Esc 取消。点击图标或用方向键切换内容，Home 和 End 选中两端。 |
| `C59` 图片预览 | viewer | 双击、捏合、滚轮或加减键缩放至 1–5 倍。放大后拖动或按方向键平移，0 复原。 |
| `C60` 手风琴 | accordion | 点击标题或用回车开合，展开时自动收起前一项，上下键移动焦点。 |
| `C61` 侧边检查器 | inspector | 实时预览标题以外的圆角、饱和度调整，应用后更新原卡片。关闭直接丢弃未提交的改动。 |

## 检查器的公共滑块

```ts
import '@viquard/ui/style.css'
import { surfaceMarkup, bindSurface } from '@viquard/ui/components/surfaces'

const host = document.querySelector<HTMLElement>('#photo')!
const life = new AbortController()
host.innerHTML = surfaceMarkup({kind:'inspector',label:'山海'}, {
  title:'图片调整',close:'关闭',name:'图片名称',radius:'圆角',saturation:'饱和度',
  radiusUnit:' px',saturationUnit:'%',entry:'数值',reset:'还原',apply:'应用'
})
bindSurface(host,life.signal)
```

`bindSurface` 负责绑定两个共享滑块，无需再次调用 `bindAdjust`。按 Esc 丢弃未提交值。独立应用的材质和可选 WebGL 渲染入口见下文。另见[曲线测量与复现方法](../research/glass-curves.md)。

## 在应用里接入

```ts
import '@viquard/ui/style.css'
import { surfaceMarkup, bindSurface, type SurfaceChange } from '@viquard/ui/components/surfaces'

const host = document.querySelector<HTMLElement>('#gallery')!
const life = new AbortController()
host.innerHTML = surfaceMarkup({
  kind: 'dock',
  label: '浏览相册',
  items: [
    { label: '照片', icon: 'photo', value: 'photos' },
    { label: '地点', icon: 'pin', value: 'places' }
  ]
})
bindSurface(host, life.signal)
host.addEventListener('vq-surface-change', event => {
  const { kind, action, value } = (event as CustomEvent<SurfaceChange>).detail
  if (kind === 'dock' && action === 'select') console.log(value)
}, { signal: life.signal })

// 卸载或替换容器前调用 life.abort()
```

每个容器挂载一次，可包含多个实例。沿用应用的材质初始化和主题设置。每项可提供 label、detail、value、icon、image 和 alt。轮播、手风琴和工具坞的 initial 从 0 开始。向导每步的 choices 是字符串数组，分享面板通过 shareText 接入文本。

事件 vq-surface-change 向上冒泡，detail 包含 kind、action 和字符串 value。操作表、命令面板和工具坞的 select 返回当前项的 value，缺省返回 label。向导 finish 和检查器 apply 返回 JSON 字符串，可分别解析为选择列表和含 title、radius、saturation 的对象。应用可按需接入业务逻辑，示例不会向远端发送数据。

## 内容与协作组件 C62–C72

入口为 `@viquard/ui/components/collection`。先生成静态标记，插入宿主后绑定。可在同一宿主使用多个控件。卸载或替换内容前调用 `abort()`。

```ts
import '@viquard/ui/style.css'
import { collectionMarkup, bindCollection, type CollectionEvent } from '@viquard/ui/components/collection'

const host = document.querySelector<HTMLElement>('#workspace')!
const life = new AbortController()
host.innerHTML = collectionMarkup({
  kind: 'sidebar',
  items: [
    { label: '收件箱', note: '海岸日记' },
    { label: '星标', note: '旅行手册' }
  ]
}, { navigation:'工作区', collapse:'收起侧栏', expand:'展开侧栏' })
bindCollection(host, life.signal)
host.addEventListener('vq-collection', event => {
  const { kind, value } = (event as CustomEvent<CollectionEvent>).detail
  if (kind === 'sidebar') console.log(value)
}, { signal: life.signal })
```

| 示例 | kind | 配置和使用 |
|---|---|---|
| [C62 侧栏](../../index.html?glass=1#C62) | sidebar | items 含 label、note。收起时保留栏目图标和可访问名称。 |
| [C63 徽标](../../index.html?glass=1#C63) | badge | count 取 0 至 999。零时隐藏数字，仍提示已读状态。 |
| [C64 时间线](../../index.html?glass=1#C64) | timeline | items 使用 label 表达阶段，note 给出时间和说明。 |
| [C65 树形选择](../../index.html?glass=1#C65) | tree | items 使用 label 表达组，note 以竖线分隔叶节点。选择结果包含路径。 |
| [C66 对话输入](../../index.html?glass=1#C66) | composer | initial 和 placeholder 为文字。仅在当前页面预览，消息按纯文本处理。 |
| [C67 旋钮](../../index.html?glass=1#C67) | dial | label 为控件名，value 为 0 至 100 整数。按 270 度有效区间换算。 |
| [C68 趋势图](../../index.html?glass=1#C68) | chart | label 为标题，values 和 labels 等长，至少两个有限值。输出为选择下标。 |
| [C69 倒计时](../../index.html?glass=1#C69) | timer | seconds 为初始时长，最多 5999 秒。结束通知值为 done。 |
| [C70 代码块](../../index.html?glass=1#C70) | code | language 和 text 均按文本渲染。复制受限时自动选中代码。 |
| [C71 图片对比](../../index.html?glass=1#C71) | compare | before、after 是两侧标签。绑定第三个参数传入 afterImage，省略 beforeImage 则左侧为灰度。 |
| [C72 引导](../../index.html?glass=1#C72) | tour | items 使用 label、note。可跳过、直达步骤、按 Esc 或完成全部步骤。 |

## 注册应用底图

组件库完整样式包含玻璃外观。只有在应用掌握实际底图时才使用位置采样。下面的示例假定页面已选择 L2，宿主设置了 `data-tier` 和辅助显示偏好，且底图 canvas 已经绘制完成。

```ts
import { bindGlassBackdrop, bindRadiance, bindSpecular } from '@viquard/ui/components/basic'

function mountGlass(host: HTMLElement, image: HTMLCanvasElement, signal: AbortSignal) {
  host.classList.add('vq-glass-host')
  host.style.backgroundImage = 'url("' + image.toDataURL() + '")'
  host.style.backgroundSize = '100% 100%'
  bindSpecular(host, signal)
  bindRadiance(host, signal)
  bindGlassBackdrop(host, signal, { background: () => image })
}
```

- 为每个区域添加 `vq-glass-host`，指定同源、不可变的二维画布，每幅最多 1,048,576 像素。切换背景时提供新的画布。采样支持按百分比设置宽度、水平位置和 100% 高度。局部配图可用 `local(surface)` 返回含 canvas 和视口 bounds 的对象。示例见 [control-glass.ts](../../apps/lab/control-glass.ts)。
- C56 轮播同时显示两张图时，`local(surface)` 返回左图，并在 `neighbor` 中提供右图的 `canvas`、`bounds` 和可见起点 `start`。起点使用视口横坐标，按屏幕上的左右位置判断，适用于首尾循环和从右到左的布局。控制条根据当前图像位置采样，阅读区在线性光空间内扩散，保留边缘折射。单张投影在 L1 和 L2 下分别最多为 14,000 和 22,000 像素。
- 常规表面按照圆角距离场计算入射方向和菲涅耳反射，中心透明，单张边缘图最多 42,000 像素。卡片进入视口后按空闲时间处理，离屏时清理。手势高光跟随指针位置和速度。关闭光学或启用辅助显示时撤掉相关图层。
- 图片对比仅采样把手附近的横向条带。画布无法读取外域图片时，仍能使用原生范围输入和 CSS 分界线。滑块、分段选择、开关沿用各自的 WebGL 绘制。组件库不截取整个宿主页面。
- `bindGlassBackdrop` 管理控件底图。`bindOptics` 与 `createRenderer` 负责活动镜片，单独接入见[安装与使用](../usage.md)。画廊的浮层背景投影由应用提供。普通宿主仍可使用原生对话框和合成器支持的背景滤镜。
- `@viquard/ui/dom/pressure` 的 `monitorOptics(signal, hold, drop)` 读取宿主的保持选项。开启时，长帧不会降低 L1 或 L2 的档位与光学细节。画廊默认保持，关闭保持选项才开始测量负载。重新开启时清除旧的慢帧记录和待执行的降档请求。浏览器失去上下文仍需宿主处理。

## 配色对比度与每周重复 C73–C74

[文字配色对比度](../../index.html#C73) 使用 `@viquard/ui/components/nav` 的 `contrastRatio` 和 `bindContrast`。可用同一模块的 `bindColor` 增强两个颜色字段。预览与判断均按不透明 sRGB 六位颜色计算。遇到半透明玻璃、图片或渐变时，应先确定文字背后实际合成的底色，并检查最不利位置。

示例表单用 `text` 和 `background` 提交两个六位色值。预设色和 HSB 输入只用来调色。重置表单会恢复初始配色，并更新样文和对比度。

`contrastRatio('#777777', '#ffffff')` 约为 4.48，低于普通正文 AA 所需的 4.5。用原始数值判断，显示时向下截到两位。大字 AA 的门槛是 3，普通正文 AAA 是 7。参见 [WCAG 对比度](https://www.w3.org/WAI/WCAG22/Understanding/contrast-minimum.html)。自动字色仅比较黑、白两种字色。

[每周重复](../../index.html#C74) 通过 `@viquard/ui/components/data` 导出 `weeklySchedule`、`bindWeekdays`、`weekCodes` 和 `Weekday`。规则按周一至周日排序，先去重，再按本地日历逐日计算，包含选中的起始日。

```ts
import { weeklySchedule } from '@viquard/ui/components/data'

const { dates, rule } = weeklySchedule(['MO', 'WE', 'FR'], new Date(2028, 1, 28))
// 当地日期为 2 月 28 日、3 月 1 日和 3 月 3 日。
// rule 为 RRULE:FREQ=WEEKLY;BYDAY=MO,WE,FR
```

`bindWeekdays(root, signal, update)` 读取带 `data-weekday` 的复选框，值为两位星期代码。快捷按钮的 `data-weekdays` 由空格分隔。表单复位或禁用单日会更新预览，空选择返回空规则和空日期数组。示例停用空的规则字段，以免提交无效值。返回日期的正午仅用于日历计算。写入日历时，宿主仍需指定开始时间和时区，详见 [RFC 5545 第 3.3.10 节](https://www.rfc-editor.org/rfc/rfc5545#section-3.3.10)。

## 标签与信息 C75–C78

这四组通过 `@viquard/ui/components/data` 导出，样式使用完整的 `@viquard/ui/style.css`。组件离开页面时中止绑定所用的 `AbortController`。

### 三档材质与反馈

| 区域 | L0 基础 | L1 动效 | L2 光学 |
| --- | --- | --- | --- |
| 搜索栏（C15） | 清晰底色与焦点框，紧凑容器仍可呼出输入框 | 可中断的展开、返回与短距离位移 | 浮层按实际宽高申请模糊，额度不足时只保留窄边或实色面 |
| 标签（C75） | 状态图标、勾号、删除按钮和剩余数 | 局部亮边，增删时相邻项平滑让位 | 已登记的画作可供边缘采样，正文前保留有色衬底 |
| C76–C78 | 当前步骤、提示内容和详情值始终用 DOM 显示 | 当前标记、操作面和展开反馈随交互变化 | 增强当前标记与操作面的局部光泽，不在整段文字上叠加位移 |

切换档位不替换表单控件。系统要求减少动态效果、降低透明度或启用强制配色时，画廊优先使用基础档。接入时保留原生焦点和文字，勿单独强开滤镜。浮层与画廊的阅读面共用[整页额度](../engineering/performance.md)，按实际像素比和每边三倍半径计算。先给交互中的浮层分配额度。画廊超出额度的阅读面保留边线、文字对比和已有的静态背景。

### 标签

用 `tagMarkup({ label:'已发布', tone:'success' })` 放置单个标签。可用的状态为 `neutral`、`info`、`success`、`warning` 和 `error`。状态文字本身要清楚，不能只靠颜色传达结果。可选标签用勾号表达选择，省略 `selected` 就只显示文字与状态图标。移除操作有独立按钮。`disabled` 同时禁用选择与移除。

```ts
import { tagsMarkup, bindTags } from '@viquard/ui/components/data'

const life = new AbortController()
const slot = document.getElementById('topics')!
slot.innerHTML = tagsMarkup({
  label: '作品标签',
  limit: 3,
  items: [
    { label: '风光', value: 'landscape', selected: true, removable: true },
    { label: '人像', value: 'portrait', selected: false, removable: true },
    { label: '黑白', value: 'mono', selected: false },
    { label: '已审核', tone: 'success' },
  ]
})
const read = bindTags(slot.querySelector<HTMLElement>('.vq-tags')!, life.signal, state => {
  console.log(state.selected)
})
console.log(read().values)
```

不设 `limit` 时全部换行显示。设定后，容器缩窄会减少初始显示数量，展开按钮显示剩余项数。隐藏的项仍参与选择。Delete 和退格键只移除焦点所在的可移除标签。撤销依次恢复最近删除的原节点，保留顺序和值。多语言文案可由 `tagsMarkup` 的第二个参数传入，保留 `{label}` 和 `{count}`。

### 步骤条、行内警告与详情列表

- [步骤条](../../apps/lab/steps.ts) 用有序列表容纳 `button[data-step]`，配合 `[data-step-prev]`、`[data-step-next]`。通过 `bindSteps({ root, index, change }, signal)` 绑定，从 0 开始计数。仅下一步解锁新位置，方向键、Home 与 End 可返回已到达的位置。真实表单的校验由宿主负责。
- [行内警告](../../apps/lab/alert.ts) 用 `alertMarkup(options, copy)` 配合 `bindAlert(root, signal)`。可设置 `info`、`success`、`warning`、`error` 四种语气，按需配置详情文字、默认展开和关闭入口。关闭后可以恢复消息。
- [详情列表](../../apps/lab/descriptions.ts) 用 `descriptionsMarkup({ title, items, secondary }, copy)` 生成描述列表，通过 `bindDescriptions(root, signal)` 绑定。每项传入 `label`、`value`，按需设置 `copyable`。只有用户点复制按钮才请求写入剪贴板。复制失败时仍可选择值。
