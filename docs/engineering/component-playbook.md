# 通用组件开发与安全检查

[开发计划](../development.md) · [能力清单](../design/capabilities.md) · [工程规范](standards.md) · [包与生命周期](architecture.md) · [玻璃效果](../design/glass-recipes.md)

开发一个控件时，先写清用户能做什么、谁保存最终值、什么情况必须拒绝这次操作。下文用 C25 的地区单选演示一次改动。标为「现有」的段落描述当前 Web 包，其他步骤是开发与评审要求。验收情形需要在对应候选上实际执行。

## 1. 从一项操作确定改动边界

以「用键盘改地区，取消时保留原选项」为例，按[工作包](../delivery.md)归到 WP06、REQ06、AC06。先在[选择与补全](../../index.html#C25)复查，记录可推翻预期的动作，例如只移动焦点后按 Esc，表单的提交值却已改变。

| 发现 | 处理方式 | 例子 |
| --- | --- | --- |
| 公开入口已支持所需行为 | 补消费示例和缺失的验证 | 宿主有原生单选下拉框，可以用 `bindSelectField` |
| 画廊重复拼装同一结构 | 保留原控件，提取插槽、状态和销毁约定，换一组数据复验 | [表单示例](../../apps/lab/data-fields.ts)里的标签、说明、错误可独立抽取，城市数据留在场景 |
| 现有行为有适用限制 | 给越界用法写失败用例，再决定扩展或保留原生路径 | `multiple` 保留原生多选。需要预选、应用、取消时，先定义三者的事件合同 |
| 只有业务主体、权限或文案不同 | 宿主组合已有控件，传入允许的动作和结果 | 连点保护可复用 `bindTask`，办理结果由宿主查询并回填 |

提交前要能沿[组件索引](../design/sources.md)找到实现、装配点、公开入口、基础样式或完整样式、直接消费者和拒绝用例。没有现成入口的能力要在计划中标注，避免让调用方依赖画廊私有函数。

## 2. 现有示例 · 把原生单选下拉框接到独立页面

画廊 C25 在[地区字段](../../apps/lab/data-picker.ts)里自行提供按钮和菜单，调用 `bindSelect`。[尺寸与样式](../../apps/lab/studio-variants.ts)使用更短的 [`bindSelectField`](../../packages/components/data/data-select.ts)。两条路径都由[同一选择逻辑](../../packages/components/data/data-picker.ts)更新原生 `select`。

以下是单实例消费夹具。在装好本库开发包的宿主中，用打包器加载 `@viquard/ui/style.css`，把 HTML 放进页面，TypeScript 作为宿主模块。保留[字段容器](../../packages/components/nav/controls.css)的 `vq-select-field` 类。样式不可用时跳过增强，显示原生字段。

```html
<form id="report-filter">
  <label for="report-region">地区</label>
  <div class="vq-select-field">
    <select id="report-region" name="region" aria-label="地区">
      <option value="east" selected>华东</option>
      <option value="south">华南</option>
    </select>
  </div>
  <button type="reset">恢复默认值</button>
</form>
```

```ts
import { bindSelectField } from '@viquard/ui/components/data'

export function mountRegion(form: HTMLFormElement, signal: AbortSignal): void {
  const field = form.elements.namedItem('region')
  if (!(field instanceof HTMLSelectElement)) throw new TypeError('地区字段缺失或重名')
  bindSelectField(field, 'report-region-panel', signal)

  // 现有绑定的微任务可能早于原生重置。等默认动作完成后只同步显示。
  form.addEventListener('reset', event => {
    if (event.target !== form) return
    const timer = window.setTimeout(() => {
      signal.removeEventListener('abort', cancel)
      if (!signal.aborted && !event.defaultPrevented && field.form === form) {
        field.dispatchEvent(new Event('vq-sync'))
      }
    }, 0)
    function cancel() {
      window.clearTimeout(timer)
    }
    signal.addEventListener('abort', cancel, { once: true })
  }, { signal })
}
```

宿主在表单就绪后创建 `const view = new AbortController()`，将该表单元素和 `view.signal` 传给 `mountRegion`，离开时调用 `view.abort()`。多实例要为字段、面板和派生的 `-trigger` 按钮分配互不冲突的本地 ID。每次挂载只绑定一次，重挂要换新信号。

**为什么要补重置同步。** 在 `7198623` 的独立消费页里，只接 `bindSelectField`，选华南再用指针点原生重置按钮。Chromium、WebKit 和 Firefox 中，重置监听里的微任务仍读到 `south`。下一任务里实际值已变成 `east`，按钮仍显示华南。直接执行 `form.reset()` 却能同步。上面的监听是此单实例示例的临时处理，延后到下一任务读取当前值，不发用户提交事件。宿主变更字段所属表单前须先卸载。待共享绑定同时通过两种重置、取消和卸载用例后，移除这段监听并重测。

### 按这个顺序验收

1. 禁用页面脚本，用原生下拉框选择华南。用外部测试工具读取表单，核对 `region` 值为 `south`。随后新开一个启用脚本的 L0 页面。L0 只约束效果，不能代替无脚本验收。
2. 从默认华东开始，打开菜单，方向键移到华南，按 Esc。焦点回触发按钮，值仍为 `east`，没有 `input` 或 `change`。再次打开并确认华南，原字段依次各发一次 `input` 和 `change`，表单只含一个 `region`。再次选同一项不重复发出事件。
3. 从选中华南的状态独立开始每种重置。分别点「恢复默认值」和调用 `form.reset()`，确认重置处理后下一任务里原字段、按钮文字和可访问名称都回到华东。另测 `preventDefault()` 阻止重置时仍为华南、重置时卸载不再同步旧实例。用另一个正常挂载的实例测试程序同步，设置 `field.value = 'south'` 并对该字段派发 `new Event('vq-sync')`。按钮同步为华南，用户确认次数不增加。见[值同步与还原](../../packages/components/shared/field-value.ts)。
4. 打开菜单时卸载。检查派生按钮和面板已移除，标签重新指向原字段，原来的 Tab 顺序和可访问属性恢复，选中值不变。新挂载再改值，每种事件仍各一次。分别用禁用字段、`multiple` 和 `size > 1` 验证，禁用时不能改变值，后两种保留原生控件。

## 3. 把同一范式用于新组件

**放对代码。** 按根目录 `tsconfig.json` 做严格检查。外部数据从 `unknown` 收窄，核对类型、枚举、数量上限、有限数和缺省语义。明确区分缺值、零、空结果和不可披露。状态用判别联合，分支穷尽处理。类型断言不能替代运行时校验。手写源码按[边界检查](../../tools/boundaries.mjs)拆分，单文件上限 350 行，函数含嵌套上限 60 行。禁用显式 `any`、空异常处理及压制诊断的注释。

- 令牌在 `tokens` 维护，预算改[机读源](../../spec/budgets.json)。`core` 接收显式时间、几何和事件做纯计算。`dom` 管浏览器输入、读写布局和[共享帧调度](../../packages/dom/scheduler.ts)。`components` 绑定控件语义，组件族之间的共同逻辑提到 `shared`，不能跨族导入私有实现。
- 宿主只用[打包清单](../../tools/package.mjs)声明的子路径。源码允许的内部依赖不一定对包外开放。组件不得导入可选的 `glass` 或画廊。根据[依赖登记](../../spec/dependencies.json)，当前不允许增加运行时依赖。修改入口、样式依赖或工具版本时，先加[拒绝样例](../../tests/contracts.test.mjs)，再同步规则、声明和消费夹具。

**先写语义，再画效果。** 真链接负责导航，操作用原生按钮，表单内非提交按钮显式写 `type="button"`。行尾按钮与主链接并列。输入有可见标签，提示和错误与字段关联，分组有组名。禁用阻断所有入口，只读保留允许的阅读与复制。仅设置 `aria-disabled` 时还要拦住操作。键盘焦点、预选和已确认值各自可辨，普通拖动任务提供点按或键盘替代。

**区分值和文案。** 上例中的 `east` 是稳定值，华东是可翻译文案。切换语言只更新显示，提交前用 `FormData` 检查实际字段。动态列表中的键还要在同一范围内唯一。若收到重复键，保留原选择并交给宿主处理，不能按最后一行覆盖。

| 生命周期 | 由谁更新 | 必须排除的错误 |
| --- | --- | --- |
| 初始化 | 先接纳已输入的值和选区。非受控字段由原生控件持值，受控字段只向宿主发意图并反映回填值 | 初始化触发提交，默认值覆盖自动填充，标签或 ID 串到另一实例 |
| 输入与组字 | 文本保留原串、光标、选区和解析时的语言。组字期间让输入法处理按键。浮层跳过已处理事件和编辑区的光标键 | 中文选词触发确认，面板劫持 Home，切语言后把 `09：05` 或小数改成别的值 |
| 查询与选择 | 按本次挂载、授权范围、对象与查询代次核对结果。过滤时先停用旧候选，取消可取消的查询，迟到的成功和失败都丢弃 | 同名对象靠显示文字区分，已关闭的建议因旧请求再次打开 |
| 拖动与绘制 | 输入处理保留最后抬起坐标。预览和提交分离，真实取消回原值。动画只消费当前快照，装饰层排除命中、焦点和读屏 | 滚动中断装饰吞掉正常点击，动画结束发业务请求，光学降档重置表单 |
| 离开与重挂 | 先使旧回调失效，再撤销本实例的监听、捕获、观察器、帧请求、动画、定时器和资源句柄。释放可重复调用 | 旧结果写入同名新实例，共用资源被另一实例提前销毁 |

**稳定身份的反例。** 两行都叫「林」，第二行提交后移到首行。把提交时的位置先映射到当时的行键和字段键，再查当前获准的那一行。修订仍适用才展开所属分组、滚入可见范围并聚焦。行已删除就保留可披露的摘要，修订已变则提示重新校验。现有 [`bindSuggestions`](../../packages/components/data/data-fields.ts)只提交文字，[`bindRowMarker`](../../packages/components/data.ts)面向静态等高行。动态对象选择需另外传稳定键、可见的消歧说明并按当前行重新定位。

## 4. 处理不可信输入和权限变化

以下约束用于组件与宿主交接。用合成数据同时测允许路径和拒绝路径，实际产品的授权验证由对应宿主另行记录。

| 边界 | 实施与拒绝条件 |
| --- | --- |
| 文本、图标与错误 | 普通文本节点用 `textContent`，输入用 `value`，图标按本地登记名选择。标题、文件名、翻译和异常消息不拼进 HTML、样式、脚本或事件属性。带尖括号的标题应原样显示。见 [OWASP 输出处理](https://cheatsheetseries.owasp.org/cheatsheets/Cross_Site_Scripting_Prevention_Cheat_Sheet.html) |
| 链接与动作 | 将动作键映射到本地允许的处理器。未知动作只给安全说明。返回目标由宿主解析已登记的路由引用。外链按解析后的协议、来源和路径检查允许范围，不接受任意回跳地址。见 [OWASP 跳转校验](https://cheatsheetseries.owasp.org/cheatsheets/Unvalidated_Redirects_and_Forwards_Cheat_Sheet.html) |
| 可见性与权限 | 服务逐请求核验目标与动作，界面只接收获准的数据。隐藏按钮、禁用控件和客户端校验都不能承担授权。未知范围先遮蔽，核验前禁止操作。见 [OWASP 授权检查](https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html) |
| 文件与预览 | 现有 [`bindFileSelection`](../../packages/components/data/data-fields.ts)一次只接收一个文件，选择和拖入共用校验。数量、大小和类型先做用户提示，服务另行核验内容与权限。传输结束仍待核验。选择回调后绑定会清空原生输入。由宿主保存已接受的文件，拒绝新文件时保留此前合法选择，替换、失权和卸载时释放对应预览地址。见 [OWASP 文件上传](https://cheatsheetseries.owasp.org/cheatsheets/File_Upload_Cheat_Sheet.html) |
| 资源与采样 | 普通业务内容默认不可采样。局部装饰只读当前场景获准的来源，检查尺寸、裁剪、版本与预算。过期时停绘并释放，不能显示上一对象的残影。禁止采集整页、凭据、表单正文和编辑器内容。见[来源与资源归属](architecture.md) |
| 日志与证据 | 诊断只记必要的场景编号、事件类别、耗时、实际档位和脱敏原因。密码、验证码、令牌、正文、文件内容、完整链接与原始响应不进日志、回放、地址或通用草稿。截图也用合成数据。见 [OWASP 日志处理](https://cheatsheetseries.owasp.org/cheatsheets/Logging_Cheat_Sheet.html) |

**双窗口复验。** 在甲窗口展开详情和建议，乙窗口切号或撤权。甲收到范围失效通知后先阻断旧动作和显示，再清除相关视图、页标题、读屏描述、计数、建议、预览和采样缓存。归还焦点时只选仍获准的入口。离页前遮蔽敏感内容，从往返缓存恢复时重新核验再显示。让之前的查询最后返回，旧内容仍不得重新出现。

**提交中断。** [`bindTask`](../../packages/components/data.ts)只在当前任务活跃时阻止同一绑定重复启动。现有实现调用 `done()` 也会终止该任务的信号，不能把信号终止解释为业务撤销。已发送但结果未知时由宿主查原操作，禁止自动重发。只读查询失败可以单独重试。回执、草稿和关闭后的恢复见[流程验收](flow-acceptance.md)。

## 5. 让验证覆盖实际使用者

下列是选择控件改动的本地检查示例。在根目录按 [README](../../README.md) 准备依赖和相应浏览器后执行。其他改动按[工程规范](standards.md)选择用例。

```sh
pnpm lint
pnpm typecheck
pnpm build
pnpm spec:check
pnpm test
pnpm test:consumer
node tools/browser.mjs --case=consumer
node tools/browser.mjs --case=data
node tools/browser.mjs --case=picker
node tools/browser.mjs --case=data-interactions
node tools/browser.mjs --case=studio-variants
```

- [轻量消费页](../../tools/consumer.mjs)打包并离线安装私有制品，六控件入口明确排除 `data`。[对应浏览器用例](../../tests/consumer.browser.mjs)覆盖基础、增强和光学丢失。要交付上述单选框，还需在独立目录只安装同一份本地压缩包，禁用安装脚本与外部请求，加载完整样式，实际运行第 2 节。禁止用仓库源码、画廊样式或开发服务器补齐依赖。
- [数据交互](../../tests/data-interactions.browser.mjs)检查旧候选和程序同步，[选择器](../../tests/picker.browser.mjs)检查定位、键盘和收回期间重开，[尺寸与样式](../../tests/studio-variants.browser.mjs)覆盖紧凑单选入口。改动还影响其他消费方时，沿调用处补测，例如[文稿检查器](../../tests/studio-document.browser.mjs)。
- 提交说明写明用户操作与编号、候选与证据、未测项及回退办法。保留首次失败的输入与差异。若增强影响原生表单，先停用绑定、恢复字段与焦点，再用同一序列复验。自动回放、实际读屏、真机性能与宿主验收分别记录，判据见[验证协议](../verification.md)。
