# 组件能力清单与验收反例

[开发计划](../development.md) · [控件源码与示例](sources.md) · [接入与导出](../implementation.md) · [两条任务验收](../engineering/flow-acceptance.md)

选定一项工作后，先从「起点」打开可复用的实现，再用最后一列设计一个会失败的测试。批次沿用设计优先级。能力编号用一字母加两位数字，例如 D01 表示头像，设备 D1 表示旧办公本。英文名只作讨论和检索用。可从包中导入的路径以[实际导出表](../../tools/package.mjs)为准。

## 如何估算工作量

以下判断对应 Web 源码 `7198623`。**新增**指需要补齐独立的通用职责，可由原生结构或样式实现。**扩展**指现有控件还缺关键行为。**抽取**指画廊或内部已有可整理的主体。**组合**指先用现有和计划中的基础件做样例。**宿主**指产品拥有状态和决策，库只补必要的显示及事件接口。组合项可能仍受前置能力阻塞。

| 批次 | 新增 | 扩展 | 抽取 | 组合 | 宿主 | 合计 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| P0 | 8 | 13 | 6 | 10 | 2 | 39 |
| P1 | 2 | 7 | 1 | 12 | 1 | 23 |
| P2 | 1 | 1 | 0 | 4 | 2 | 8 |
| 总计 | 11 | 21 | 7 | 26 | 5 | 70 |

另按[原有控件](components.md)自身的核心用途核对 37 组。两种分类相互交叉。例如 C19 的菜单可独立使用，交给确认框时的焦点接力仍需 N04。两张表分别计数，不据此计算完成率。

| 现有核心用途 | 组数 | 控件 |
| --- | ---: | --- |
| 可直接复用 | 12 | C02、C03、C04、C05、C08、C09、C12、C18、C19、C21、C34、C37 |
| 关键装配待抽取 | 4 | C11 顶栏路径、C16 紧凑操作、C17 列表返回、C30 数据状态 |
| 部分覆盖 | 21 | C01、C06、C07、C10、C13–C15、C20、C22–C29、C31–C33、C35、C36 |

下表「起点」中，控件编号链接到一处相关源码，旁边的「测试」链接到可改造的邻近用例。已有代码和测试的作用范围见[实现索引](../implementation.md)。最后一列是拟验收行为，当前可复现的偏差另见[首批回归](../development.md#regression)。

[基础](#base) · [导航](#nav) · [对象](#data) · [输入](#input) · [结果](#result) · [组合](#flows) · [关系](#graph)

<a id="base"></a>

## B　基础、材质与交互

先把所有档位共享的值、焦点与布局写清楚，再按[材质配方](glass-recipes.md)为有来源的表面加效果。

| 编号与能力 | 批次 | 处理 | 起点 | 交付与验收 |
| --- | --- | --- | --- | --- |
| B01 主题与偏好 <br>`ThemeScope` | P0 | 扩展 | [C03、C04、C10](../../packages/tokens/theme.css) · [测试](../../tests/color-adjust.browser.mjs) | 主题可限定在局部。改明暗、字号与辅助偏好时保留两个独立表单的选区。 |
| B02 排版与双向文本 <br>`Text` | P0 | 扩展 | [C06、C11、C24](../../packages/components/basic/typography.css) · [测试](../../tests/base-rendering.browser.mjs) | 统一正文、说明、数字与截断样式。在 RTL 句中隔离英文编号和金额，截断后仍可读全称。 |
| B03 图标与图文标签 <br>`Icon / Label` | P0 | 抽取 | [C01、C11](../../packages/components/nav/nav-icon.ts) · [测试](../../tests/nav-icon.browser.mjs) | 从有名称的图标按钮抽取图文标签。仅镜像方向性图标，图源失败时保留可见名称。 |
| B04 布局原语 <br>`Stack / Inline / Wrap / Grid / Divider / Spacer` | P0 | 扩展 | [C07、C12、C34](../../packages/components/basic.css) · [测试](../../tests/base-rendering.browser.mjs) | 用容器宽度和内容优先级控制换行。双栏变单栏不改变阅读顺序，静态分隔线不用拆分控件。 |
| B05 材质与形状 <br>`Surface / GlassGroup` | P0 | 抽取 | [C18、C19、C37](../../packages/dom/surface.ts) · [测试](../../tests/scroll-refraction.browser.mjs) | 抽取阅读面、浮动操作层和组衬底。避免父子重复采样，撤去投影许可后清除图层并保留操作。 |
| B06 命中、焦点与播报 <br>`HitTarget / FocusRing / Announcer` | P0 | 扩展 | [C01、C07、C29、C35](../../apps/lab/data.ts) · [测试](../../tests/contact.browser.mjs) | 统一焦点轮廓、命中边界和播报范围。同一完成事件由进度条和结果区同时收到时只播报一次。 |
| B07 视口与避让 <br>`ViewportInsets` | P0 | 扩展 | [C10、C16、C23、C26](../../packages/components/nav/nav-popup.ts) · [测试](../../tests/layers.browser.mjs) | 同一容器统一计算边缘、安全区、键盘及多条浮栏。旋转并收键盘后末行可见，留白只算一次。 |
| B08 动作与中断 <br>`MotionCoordinator` | P0 | 扩展 | [C03、C09、C17、C37](../../packages/dom/transitions.ts) · [测试](../../tests/interrupt.browser.mjs) | 统一跨层中断和销毁。反向、改偏好再卸载后，旧动画不能覆盖新对象或触发提交。 |

<a id="nav"></a>

## N　导航、页面与浮层

以一个窗口、一套当前对象和一份草稿开始。列表和详情可以分栏，进入与退出仍走同一条路径。

| 编号与能力 | 批次 | 处理 | 起点 | 交付与验收 |
| --- | --- | --- | --- | --- |
| N01 自适应外壳 <br>`AdaptiveShell` | P0 | 组合 | [C10、C11、C13、C17、C34](../../apps/lab/studio-project.ts) · [测试](../../tests/sidebar.browser.mjs) | 组合 B07、N03 和现有栏目控件。窄宽切换保留对象和草稿，隐藏导航退出焦点顺序。 |
| N02 页面与分区 <br>`Page / Section / SectionHeader` | P0 | 抽取 | [C11、C14](../../apps/lab/gallery.ts) · [测试](../../tests/gallery-nav.browser.mjs) | 抽页面、标题、说明及底部留位，解除画廊卡片的宽度约束。折叠前先移出内部焦点。 |
| N03 来源与返回 <br>`ReturnAnchor` | P0 | 宿主 | [C10、C17、C33](../../apps/lab/nav-reading.ts) · [测试](../../tests/nav.browser.mjs) | 宿主保存窗口、栏目、来源和对象。库恢复可见行、偏移与焦点。原行消失时转到允许的邻项或标题。 |
| N04 浮层协调 <br>`OverlayHost` | P0 | 扩展 | [C19、C20、C22、C23](../../packages/components/nav/nav-menu-directory.ts) · [测试](../../tests/nav.browser.mjs) | 菜单直接交焦点给下一层，记住最终返回点和关闭原因。一次返回只关闭最上层。 |
| N05 自适应面板 <br>`AdaptiveSheet` | P0 | 扩展 | [C20、C22、C23](../../packages/components/nav/nav-modal.ts) · [测试](../../tests/layers.browser.mjs) | 让选择器的头部、内容和尾栏能承载表单。Home 留给光标，半屏切全屏保留输入，关闭可被拒绝。 |
| N06 任务操作条 <br>`ActionDock` | P0 | 抽取 | [C01、C10、C12、C16、C28](../../apps/lab/nav-reading.ts) · [测试](../../tests/studio-music.browser.mjs) | 从播放器提取紧凑布局，接工具栏的主次与更多动作。键盘出现后主操作可达，末行不被覆盖。 |
| N07 固定语言入口 <br>`LanguagePicker` | P0 | 扩展 | [C19、C25、C26](../../packages/components/data/data-calendar-grid.ts) · [测试](../../tests/calendar.browser.mjs) | 先开放日历、选择和状态文案，再放固定语言入口。换语言不改值、选区或窗口之外的默认语言。 |
| N08 详情检查器 <br>`Inspector` | P1 | 抽取 | [C13、C17、C34](../../apps/lab/studio-document.ts) · [测试](../../tests/studio-document.browser.mjs) | 从文稿检查器抽选中对象与面板接口，接 R03。从甲切乙时取消离开，仍显示甲的输入。 |
| N09 搜索、筛选与排序 <br>`SearchScope / FilterBar / SortMenu` | P1 | 组合 | [C02、C15、C19、C25、C32](../../apps/lab/studio-project.ts) · [测试](../../tests/studio-project.browser.mjs) | 分开待应用条件和生效条件。取消后标签和结果复原，旧查询回包不覆盖新结果。 |
| N10 命令入口 <br>`CommandPalette / ShortcutHint` | P2 | 组合 | [C12、C15、C19](../../apps/lab/studio-parts.ts) · [测试](../../tests/studio-gallery.browser.mjs) | 搜索和快捷键共用可用命令。组字时不截键，触屏可从菜单完成同一命令。 |

<a id="data"></a>

## D　对象与数据展示

身份、名称、状态和展示权限分别传递。服务目录只取得部分来源时，先交付 D08 的增量合并和单独补取。

| 编号与能力 | 批次 | 处理 | 起点 | 交付与验收 |
| --- | --- | --- | --- | --- |
| D01 头像、标志与缩略图 <br>`Avatar / Thumbnail` | P0 | 新增 | [C31](../../apps/lab/studio-music.ts) · [测试](../../tests/studio-music.browser.mjs) | 统一图片、替代文本和中性占位。图源失败或姓名不可展示时，不从受限姓名生成首字母。 |
| D02 对象行 <br>`ObjectRow` | P0 | 抽取 | [C31、C19](../../apps/lab/studio-music.ts) · [测试](../../tests/studio-music.browser.mjs) | 抽取歌曲行的主操作、说明、状态和并列的尾部动作。导航场景用真链接。点更多不打开详情，重排后高光随对象。 |
| D03 对象头 <br>`ObjectHeader` | P0 | 组合 | [C11、C31](../../apps/lab/studio-project.ts) · [测试](../../tests/studio-project.browser.mjs) | 组合 D01、D04、D05、D07。窄屏上区分不同组织的同名对象，避免顶栏和标题重复朗读。 |
| D04 状态、计数与标签 <br>`StatusLabel / Badge / Tag` | P0 | 新增 | [C02、C13、C29](../../apps/lab/studio-project.ts) · [测试](../../tests/studio-project.browser.mjs) | 状态用文字和形状呈现，移除操作留给筛选片。区分零、空、未知和不可披露。 |
| D05 键值与摘要 <br>`KeyValue / DescriptionList` | P0 | 新增 | [C20、C32](../../apps/lab/studio-doc-panel.ts) · [测试](../../tests/nav.browser.mjs) | 用语义描述列表排键值、单位和说明。长编号在 320 CSS px 下换行，修改入口直达对应字段。 |
| D06 时间、数量与金额 <br>`DateText / Quantity / Money` | P0 | 新增 | [C06、C26、C32](../../packages/core/data.ts) · [测试](../../tests/calendar.browser.mjs) | 展示精确值、单位、币种、业务日及时区。舍入与合计交宿主，未生成的金额不能显示为零。 |
| D07 范围与代表关系 <br>`ScopeLabel / ActingAs` | P0 | 组合 | [C11、C22](../../apps/lab/nav.ts) · [测试](../../tests/nav.browser.mjs) | 让 D03、D05 和 R04 明示主体、范围与对方。从本人改为代办，旧确认失效。 |
| D08 连续集合 <br>`Collection / LoadMore / SelectionSummary` | P1 | 扩展 | [C31、C33](../../packages/components/data.ts) · [测试](../../tests/pager.browser.mjs) | 按稳定键合并分页，补取失败来源。跨页重复项只出现一次，已见内容和焦点保留。 |
| D09 响应式数据表 <br>`ResponsiveTable / DataGrid` | P1 | 扩展 | [C32、C34](../../packages/components/data.css) · [测试](../../tests/data.browser.mjs) | 按列优先级收窄为行详情，编辑错误仍对应行键和列键。仅逐格编辑才引入网格键盘模型。 |
| D10 时间线与版本差异 <br>`Timeline / ChangeSet` | P1 | 新增 | [C32、C36](../../apps/lab/studio-doc-model.ts) · [测试](../../tests/studio-document.browser.mjs) | 展示事件时间、来源、版本、前后值和原因。中间版本缺失时明示缺口，不能推断无变化。 |
| D11 统计与图表 <br>`Metric / ChartSummary / Legend` | P2 | 组合 | [C32](../../apps/lab/data.ts) · [测试](../../tests/data.browser.mjs) | 用 D05、D06、D09 展示口径和明细。关掉图形仍可读到单位和缺口，不同币种不直接合计。 |

<a id="input"></a>

## I　表单、选择与输入

先固定对象键、行键、字段键和提交时的修订。先在两条原生表单行上验证 I03，再开发完整的 I08。

| 编号与能力 | 批次 | 处理 | 起点 | 交付与验收 |
| --- | --- | --- | --- | --- |
| I01 字段外壳 <br>`Field` | P0 | 抽取 | [C06、C07、C24、C25、C26](../../apps/lab/data-fields.ts) · [测试](../../tests/data.browser.mjs) | 统一原生标签、说明、必填、只读、禁用和错误关联。同名字段仅出错项关联错误。原生重置后，按钮文字与表单值一致。 |
| I02 表单分组 <br>`FormSection / FieldGroup` | P0 | 新增 | [C07、C24、C26](../../apps/lab/basic.ts) · [测试](../../tests/basic.browser.mjs) | 用字段集和图例组织组级提示，明确折叠、隐藏和停用的区别。重开时仅恢复允许保留的字段。 |
| I03 错误摘要 <br>`ErrorSummary / FieldLink` | P0 | 新增 | [C14、C24、C26、C35](../../apps/lab/studio-project.ts) · [测试](../../tests/studio-project.browser.mjs) | 用提交快照中的行键和字段键定位，展开再聚焦。第二行移到第一行仍定位原对象，已删则留在摘要。 |
| I04 单选和多选列表 <br>`ChoiceList / MultiSelect` | P0 | 扩展 | [C07、C23、C25](../../packages/components/data/data-select.ts) · [测试](../../tests/picker.browser.mjs) | 区分预选、应用和取消，支持过滤与禁用原因。筛选后取消再打开，勾选等于已提交集合。 |
| I05 数量和带单位输入 <br>`DecimalField / UnitField` | P1 | 扩展 | [C06、C24](../../packages/components/basic.ts) · [测试](../../tests/basic.browser.mjs) | 分存输入原串、解析区域和单位。保留 1.20、未完成小数和光标，宿主决定精度与舍入。 |
| I06 日期时间与时区 <br>`TimeZonePicker / ZonedRange` | P1 | 扩展 | [C26](../../packages/core/data.ts) · [测试](../../tests/calendar.browser.mjs) | 保留原文 09：05 与来源时区。重复时段显示不同偏移，不存在的本地时间给出说明。 |
| I07 参与者和收件人 <br>`EntityPicker / RecipientTokens` | P1 | 扩展 | [C02、C25](../../packages/components/data/data-fields.ts) · [测试](../../tests/data-interactions.browser.mjs) | 建议项传稳定键与消歧信息。两个都叫“林”的人可分别添加和删除，不能按显示文字去重。 |
| I08 重复行和条件项 <br>`Repeater / ConditionalField` | P1 | 新增 | [C24、C35](../../packages/components/data/data-drag.ts) · [测试](../../tests/data.browser.mjs) | 为每行分配稳定身份。删除后原位新增，旧校验结果无权命中新行，条件与保留规则由宿主提供。 |
| I09 文件队列与附件 <br>`TransferQueue / AttachmentRow` | P1 | 扩展 | [C27、C28、C30](../../packages/components/data/data-fields.ts) · [测试](../../tests/data.browser.mjs) | 按文件区分排队、传输、核验、可用和撤销。甲待核验、乙失败时，只处理乙的重试。 |
| I10 核验与恢复输入 <br>`VerificationField / CredentialEntry` | P0 | 组合 | [C24](../../apps/lab/data-fields.ts) · [测试](../../tests/data.browser.mjs) | 沿用单个原生输入与自动填充。粘贴整串只确认一次，验证码不进草稿，倒计时不逐秒播报。 |
| I11 多步表单 <br>`StepIndicator / ReviewLink` | P1 | 组合 | [C09、C17、C24](../../apps/lab/studio-proj-editor.ts) · [测试](../../tests/studio-project.browser.mjs) | 步骤给出完成条件和返回修改入口。返回后保留输入，重新计算受影响的核对项。 |
| I12 内容输入宿主 <br>`Composer / SelectionToolbar` | P1 | 宿主 | [C24、C27、C36](../../packages/components/data/data-navigation.ts) · [测试](../../tests/data-interactions.browser.mjs) | 编辑器拥有正文、选区、撤销与粘贴。工具栏只取可用命令和锚点，关闭后能恢复选区。 |

<a id="result"></a>

## R　反馈、提交与恢复

把读取、编辑、提交、查询和通知分开。按[恢复矩阵](../engineering/flow-acceptance.md#recovery)决定显示哪些动作。

| 编号与能力 | 批次 | 处理 | 起点 | 交付与验收 |
| --- | --- | --- | --- | --- |
| R01 数据状态容器 <br>`ContentState` | P0 | 扩展 | [C28、C30](../../apps/lab/data-status.ts) · [测试](../../tests/data.browser.mjs) | 区分初载、刷新、空、无匹配和来源不全。第三个来源失败时，前两个仍可见并可操作。 |
| R02 行内提示与持久横幅 <br>`InlineNotice / BannerQueue` | P0 | 扩展 | [C24、C29](../../packages/components/data.ts) · [测试](../../tests/data-interactions.browser.mjs) | 按范围、重要性和事件键合并提示。连续三次同一错误只留一个入口，关键问题持续可达。 |
| R03 草稿与离开保护 <br>`DraftState / LeaveGuard` | P0 | 扩展 | [C17、C22、C23、C26](../../apps/lab/studio-proj-editor.ts) · [测试](../../tests/studio-project.browser.mjs) | 显示本机、保存中、已保存和冲突。返回、下滑、点外部及切对象统一请求离开，取消时保留草稿。 |
| R04 核对摘要 <br>`ReviewSummary` | P0 | 组合 | [C22、C24](../../apps/lab/nav-layers.ts) · [测试](../../tests/nav.browser.mjs) | 用 D03、D05、D07、N06 列对象、影响、披露范围和期限。修订变化或已过期时重新核对。 |
| R05 提交状态 <br>`OperationStatus` | P0 | 新增 | [C28、C30](../../packages/components/data.ts) · [测试](../../tests/data.browser.mjs) | 区分本地发送、受理未知、未受理、处理中、效果待核与终态。断线后不编造办理号。 |
| R06 回执 <br>`Receipt` | P0 | 组合 | [C20、C29、C32](../../apps/lab/data-status.ts) · [测试](../../tests/data.browser.mjs) | 组合 D04–D06、R05 和 R07 重开原结果。通知送达失败不能覆盖已确认的业务结果。 |
| R07 恢复动作 <br>`RecoveryActions` | P0 | 新增 | [C12、C19、C30](../../apps/lab/data-status.ts) · [测试](../../tests/data.browser.mjs) | 只展示获准的编辑、验证、停止、复核、等待、查询或人工继续。结果未知时不重发，未知动作仅给说明。 |
| R08 会话与内容守卫 <br>`VisibilityBoundary` | P0 | 宿主 | [C17、C18、C23](../../packages/components/nav/nav-refraction.ts) · [测试](../../tests/scroll-refraction.browser.mjs) | 宿主重验身份。库清除失权范围的视图、标题、播报、计数和投影。另一窗口后退时不能恢复旧内容。 |
| R09 冲突与修订 <br>`RevisionReview` | P1 | 组合 | [C22、C36](../../apps/lab/studio-proj-editor.ts) · [测试](../../tests/studio-project.browser.mjs) | 用 D10、R03、R04 复核差异。期间权限变化，重建可见字段并作废上次确认。 |
| R10 批量结果 <br>`BatchOutcome` | P1 | 组合 | [C28、C30、C32](../../apps/lab/studio-project.ts) · [测试](../../tests/studio-project.browser.mjs) | 用 D04、R05–R07 分组展示成功、待查和未受理项。逐项启用获准动作，避免整批重发。 |

<a id="flows"></a>

## X　面向宿主的组合示例

以下是消费验证。将数据、文案和命令留在示例或宿主，只有能复用的交互约定才进入通用层。

| 编号与能力 | 批次 | 处理 | 起点 | 交付与验收 |
| --- | --- | --- | --- | --- |
| X01 服务入口与继续办理 <br>`ServiceEntry / ResumeItem` | P0 | 组合 | [C13、C30、C31](../../apps/lab/studio-catalog.ts) · [测试](../../tests/studio-gallery.browser.mjs) | 用 D02、D04、D07、R01 显示可用服务。一个目标直接进入，来源暂缺时保留已取得的结果。 |
| X02 登录回跳与邀请 <br>`TaskGate / InvitationReview` | P0 | 组合 | [C17、C22、C24](../../apps/lab/nav-parts.ts) · [测试](../../tests/nav.browser.mjs) | 用 I10、N03、R04–R08 处理邀请。只回宿主登记且仍获准的目标，提交后中断只查原结果。 |
| X03 通知与渠道 <br>`InboxRow / ChannelPreference` | P1 | 组合 | [C03、C29、C31](../../apps/lab/adjust.ts) · [测试](../../tests/adjust.browser.mjs) | 用 D02、D04、R06 分列已读、知悉、办理和送达。标为已读不改变办理状态。 |
| X04 文章、译文与来源 <br>`Article / TranslationNotice` | P1 | 组合 | [C11、C29](../../apps/lab/studio-document.ts) · [测试](../../tests/studio-document.browser.mjs) | 用 B02、D03、R02 区分原文、译文、来源和批准状态。切语言不把待审译文用于确认。 |
| X05 会话、回复与发送预览 <br>`Thread / SendReview` | P1 | 组合 | [C24、C27、C36、C37](../../apps/lab/pair-actions.ts) · [测试](../../tests/union-actions.browser.mjs) | 用 I07、I09、I12、R04、R10 核对收件人和附件。未核验不报送达，部分失败不重发全部。 |
| X06 许可、代表与复核 <br>`ConsentReview / DelegationSummary` | P1 | 组合 | [C07、C22](../../apps/lab/nav-layers.ts) · [测试](../../tests/basic.browser.mjs) | 用 D05、D07、R04、R06 展示用途、期限、后果和撤回办法。逐项许可不能合成一个总开关。 |
| X07 日程与选时段 <br>`Agenda / CalendarGrid / SlotPicker` | P1 | 组合 | [C08、C26、C31](../../packages/components/data/data-calendar-grid.ts) · [测试](../../tests/calendar.browser.mjs) | 用 I04、I06、D06、G01 切换时段列表和日历。失效给替代项，改期失败保留原预约。 |
| X08 明细与分摊 <br>`Statement / AllocationBreakdown` | P1 | 组合 | [C26、C32](../../apps/lab/data.ts) · [测试](../../tests/data.browser.mjs) | 用 D05、D06、D09、R04 解释分摊来源、冻结与可用部分。切语言保留月份和精度，新报价使旧确认失效。 |
| X09 进度、证据与人工复核 <br>`EvidenceList / ReviewRequest` | P1 | 组合 | [C27、C30、C32](../../apps/lab/studio-project.ts) · [测试](../../tests/studio-project.browser.mjs) | 用 D10、I09、R02、R07 分开事实、证据与建议。关闭建议后仍能申请更正和人工复核。 |
| X10 长任务与交付 <br>`JobDetail / DeliveryItem` | P1 | 组合 | [C27、C28、C30](../../apps/lab/data-fields.ts) · [测试](../../tests/data.browser.mjs) | 用 R05、R06、I09、D10 展示排队到领取、过期或撤回。文件传输结束不代表已交付。 |
| X11 结构化问答 <br>`QuestionGroup / ResponsePreview` | P2 | 组合 | [C07、C24、C36](../../apps/lab/basic.ts) · [测试](../../tests/basic.browser.mjs) | 用 I01、I02、I08、I11、I12 组合题组和预览。匿名作答时不承诺按个人追踪或找回。 |

<a id="graph"></a>

## G　关联浏览与空间操作

先让用户沿着可见关系单击往返。需要同时比较时间或空间位置时再增加相应视图。

| 编号与能力 | 批次 | 处理 | 起点 | 交付与验收 |
| --- | --- | --- | --- | --- |
| G01 视图切换 <br>`ViewSwitcher` | P0 | 组合 | [C08、C31](../../apps/lab/studio-music.ts) · [测试](../../tests/studio-music.browser.mjs) | 视图选择与对象、筛选分别保存。换视图再旋转不另建草稿、不发业务命令。 |
| G02 关联列表 <br>`RelationList / RelatedItem` | P0 | 组合 | [C17、C31](../../apps/lab/nav-reading.ts) · [测试](../../tests/nav.browser.mjs) | 用 D02、D04、N03 交代关系和去处。邀请到预约再回邀请，复用同一范围与任务模式下的实例。 |
| G03 对象选择 <br>`SelectionModel / SelectionBar` | P1 | 扩展 | [C02、C07、C12、C31](../../packages/components/data.ts) · [测试](../../tests/basic.browser.mjs) | 分开焦点、预选、已选和全部匹配。筛选重排后高光跟随对象，撤权同步更新数量与动作。 |
| G04 画布视口 <br>`CanvasViewport` | P2 | 宿主 | [C34、C36](../../apps/lab/studio-document.ts) · [测试](../../tests/studio-document.browser.mjs) | 画布宿主拥有可视区和渲染。关闭图形时仍能从等价列表打开原对象。 |
| G05 节点、连接和分组 <br>`Node / Edge / Cluster` | P2 | 新增 | [C14、C31](../../apps/lab/studio-proj-layout.ts) · [测试](../../tests/studio-project.browser.mjs) | 与 G02 共用可见关系集。隐藏邻居后同步移除节点、连线、计数和文字。 |
| G06 定位工具 <br>`ZoomControls / Fit / Locate / MiniMap` | P2 | 组合 | [C04、C12](../../apps/lab/studio-document.ts) · [测试](../../tests/studio-document.browser.mjs) | 用工具栏和缩放控件发送定位意图。不捏合也能定位当前对象，缩略图不包含隐藏内容。 |
| G07 移动、连接与对齐 <br>`MoveHandle / DropTarget / SnapGuide` | P2 | 扩展 | [C19、C35](../../packages/components/data/data-drag.ts) · [测试](../../tests/data.browser.mjs) | 先做可点的移动到、连接到，再补落点和对齐预览。拖动中取消只回滚预览。 |
| G08 编辑历史与空间偏好 <br>`UndoRedo / ViewState` | P2 | 宿主 | [C29、C36](../../apps/lab/studio-doc-model.ts) · [测试](../../tests/studio-document.browser.mjs) | 宿主区分编辑撤销、浏览后退、视口和业务撤回。个人布局变化不修改共享数据。 |
