# 78 组组件与测试

[文档](README.md) · [画廊操作](gallery/README.md) · [安装与调用](usage.md) · [源码](design/sources.md) · [工作包](delivery.md#follow-up)

<a id="coverage"></a>
[操作与调节](#c01) · [导航与布局](#c09) · [浮层与提示](#c19) · [表单与反馈](#c24) · [数据、编辑与对话](#c31) · [选择与填写](#c38) · [面板与快捷操作](#c50) · [内容与协作](#c62) · [表单工具](#c73)

在本地打开 `index.html`，按 `/` 输入编号。点击卡片上的「变体」或「联动」切换示例。表中最后一列指向回归测试，验收项列出还需核对的行为。

- **已接入变体** 共 12 组。原有示例与新增示例分开挂载。详见[变体分镜与失败条件](design/component-variants.md)。
- **已接入联动** 共 6 组。请求、文件传输与权限使用本地模拟。另见[跨组件设计](design/compositions.md)。
- **补验证** 需要补齐边界操作或环境证据。**复测** 优先重跑有过自动简化、降档或采样缺口的场景。每次保留初始档、过程及终态。

<a id="c01"></a>
## C01–C08 操作与调节

| 组件 | 实施工作包 | 当前示例 | 实施状态 | 重点验收 | 测试入口 |
| --- | --- | --- | --- | --- | --- |
| [C01](../index.html#C01) 按钮 | WP01 | 添加、忙碌防连点、图标操作、[原位取消、失败重试](../index.html?example=C01) | 已接入联动 | 失败保留原宽与焦点，重试只执行一次 | [control-variants](../tests/control-variants.browser.mjs) |
| [C02](../index.html#C02) 筛选标签 | WP06 | 切换、删除、拖后回弹、相邻还焦 | 补验证 | 混合禁用及隐藏项，删除最后一项时读出组名 | [basic](../tests/basic.browser.mjs) |
| [C03](../index.html#C03) 开关 | WP01、WP02、WP05 | 点击、拖动预选、提交或取消 | 复测 | 默认档快速反向，记录第一次简化及降档前的帧 | [timing](../tests/timing.browser.mjs) |
| [C04](../index.html#C04) 滑块 | WP01、WP02、WP05 | 音量只抓把手，进度可点轨，[改绑表单后重置](../tests/component-state.browser.mjs) | 复测 | WebKit 按住捕获抬升峰值，样本不足单列 | [timing](../tests/timing.browser.mjs) |
| [C05](../index.html#C05) 双端范围 | WP02、WP05 | 双输入联动、重合、键盘分离 | 补验证 | 重合后触摸选端、反向和只禁用一端 | [adjust](../tests/adjust.browser.mjs) |
| [C06](../index.html#C06) 步进器 | WP06 | 单步、手输、限值、表单复位、[按住连调](../index.html?example=C06) | 已接入变体 | 可选长按连调到边、失焦或取消立即停止 | [control-variants](../tests/control-variants.browser.mjs) |
| [C07](../index.html#C07) 选择框 | WP06 | 全选、半选、单选、动态增删和重置同步 | 补验证 | 跨表单移走成员、取消重置和全部不可选时的汇总状态 | [basic](../tests/basic.browser.mjs) |
| [C08](../index.html#C08) 分段选择 | WP01、WP02、WP05 | 原生单选、滑选、键盘及字稿 | 复测 | 默认档提交后检查简化及降档，再验禁用槽、RTL 和放大连切 | [timing](../tests/timing.browser.mjs) |

<a id="c09"></a>
## C09–C18 导航与布局

| 组件 | 实施工作包 | 当前示例 | 实施状态 | 重点验收 | 测试入口 |
| --- | --- | --- | --- | --- | --- |
| [C09](../index.html#C09) 标签页 | WP03 | 焦点与选中分离、手动激活、滑选 | 补验证 | 逐帧看反向时两端折射、字形、回弹及旧面板退场 | [nav](../tests/nav.browser.mjs) |
| [C10](../index.html#C10) 栏目导航 | WP03 | 片段链接、收展、重选保位、返回 | 复测 | 窄屏展开立即反向，核对历史、原行和画质全过程 | [platform](../tests/platform.browser.mjs) |
| [C11](../index.html#C11) 顶栏与面包屑 | WP03 | 大标题收折、路径菜单、返回 | 补验证 | 持焦祖先折入菜单或被移除时焦点有归处 | [transitions](../tests/transitions.browser.mjs) |
| [C12](../index.html#C12) 工具栏 | WP04、WP05 | 重命名、提交、撤回、更多命令 | 补验证 | 三至二至一再复原，途中反向或移除来源 | [nav](../tests/nav.browser.mjs) |
| [C13](../index.html#C13) 侧栏与抽屉 | WP03 | 常驻、窄容器抽屉、单份导航 | 补验证 | 大字号跨阈值往返，保留手动折叠和当前项 | [sidebar](../tests/sidebar.browser.mjs) |
| [C14](../index.html#C14) 折叠目录 | WP03 | 原生折叠、选择和中途反向、[键盘树与延迟子级](../index.html?example=C14) | 已接入变体 | 完整树单一入口、父子方向键与虚拟行焦点 | [layer-variants](../tests/layer-variants.browser.mjs) |
| [C15](../index.html#C15) 搜索栏 | WP03 | [五种布局和焦点保持](../tests/search.browser.mjs)、清除、取消、本地过滤、[搜索展开接异步补全](../index.html?example=C15) | 已接入联动 | 与补全联动，组字或关闭后旧结果不能夺焦 | [control-variants](../tests/control-variants.browser.mjs) |
| [C16](../index.html#C16) 迷你播放器 | WP03 | 播放、切歌、进度、滚动收展 | 复测 | 默认档滚动中展开再收回，分开记录前次压力和本次降档 | [platform](../tests/platform.browser.mjs) |
| [C17](../index.html#C17) 列表与详情 | WP03 | 同步路由、返回、位置恢复、[双栏与异步请求](../index.html?example=C17) | 已接入变体 | 慢加载可返回，晚到响应不能重写标题和焦点 | [layer-variants](../tests/layer-variants.browser.mjs) |
| [C18](../index.html#C18) 滚动边缘 | WP03 | 原生滚动、受控行投影、撤销授权 | 补验证 | 嵌套滚动、放大末行、复用行后无旧字影 | [scroll-refraction](../tests/scroll-refraction.browser.mjs) |

<a id="c19"></a>
## C19–C23 浮层与提示

| 组件 | 实施工作包 | 当前示例 | 实施状态 | 重点验收 | 测试入口 |
| --- | --- | --- | --- | --- | --- |
| [C19](../index.html#C19) 级联菜单 | WP01、WP04 | 右键、三级命令、逐层返回、[菜单接确认与编辑](../index.html?example=C19) | 已接入联动 | 直接转入确认或面板，期间焦点只转交一次 | [layer-variants](../tests/layer-variants.browser.mjs) |
| [C20](../index.html#C20) 信息浮层 | WP04 | 锚定、收藏、关闭 | 补验证 | 打开时移除触发器、缩放或 Tab 离开，旧层不夺焦 | [layers](../tests/layers.browser.mjs) |
| [C21](../index.html#C21) 悬停提示 | WP04 | 延迟悬停、键盘即显、Esc | 补验证 | 穿过间隙保持，提前移出取消，触摸首击执行 | [nav](../tests/nav.browser.mjs) |
| [C22](../index.html#C22) 确认对话框 | WP04 | 取消首焦、同步移除、撤销入口、[异步确认和后台警示](../index.html?example=C22) | 已接入变体 | 紧急警示与异步确认分流，失败留层且可重试 | [layer-variants](../tests/layer-variants.browser.mjs) |
| [C23](../index.html#C23) 城市选择器 | WP04 | 菜单、锚定选项、半高及全高面板、[面板草稿、放弃与保存](../index.html?example=C23) | 已接入变体 | 编辑面板保留草稿，软键盘和下拉不能隐式提交 | [layer-variants](../tests/layer-variants.browser.mjs) |

<a id="c24"></a>
## C24–C30 表单与反馈

| 组件 | 实施工作包 | 当前示例 | 实施状态 | 重点验收 | 测试入口 |
| --- | --- | --- | --- | --- | --- |
| [C24](../index.html#C24) 文本输入 | WP06 | 昵称、密码显隐和选区、多行增高 | 补验证 | 系统自动填充、真实输入法、错误关联及只读复制 | [data-interactions](../tests/data-interactions.browser.mjs) |
| [C25](../index.html#C25) 选择与补全 | WP06 | [地区下拉跳过隐藏项与隐藏组](../tests/picker.browser.mjs)、城市本地过滤和键盘选择、[请求失效、空结果及重试](../index.html?example=C25) | 已接入联动 | 交错请求、空结果、失败重试和取消后迟到 | [control-variants](../tests/control-variants.browser.mjs) |
| [C26](../index.html#C26) 日期与时间 | WP06 | 日期、时间、日期与时间各有单值和范围，按需显示日历与时分步进 | 补验证 | 区分紧凑遮罩写回、桌面外点放弃和整表保存 | [calendar](../tests/calendar.browser.mjs) |
| [C27](../index.html#C27) 文件与拖放 | WP06 | 单图校验、拒绝保留、模拟取消、[校验接进度与重试](../index.html?example=C27) | 已接入联动 | 拖出、多文件、断线和重试后旧任务不能写回 | [feedback-variants](../tests/feedback-variants.browser.mjs) |
| [C28](../index.html#C28) 进度与加载 | WP06 | 可计量进度、忙碌、逐张解码预览、取消后继续、[未知总量和骨架](../index.html?example=C28) | 已接入变体 | 未知进度转有值、骨架切内容，取消后无动画与播报 | [feedback-variants](../tests/feedback-variants.browser.mjs) |
| [C29](../index.html#C29) 通知与撤销 | WP06 | 常驻归档提示及撤销、[排队提示与持久横幅](../index.html?example=C29) | 已接入变体 | 限时通知与持久横幅分流，去重、暂停及找回 | [feedback-variants](../tests/feedback-variants.browser.mjs) |
| [C30](../index.html#C30) 异常与重试 | WP06 | 离线、空白、失败、无权限与模拟重试、[失权、帮助和重新授权](../index.html?example=C30) | 已接入联动 | 失权后拒绝旧成功，帮助和重新授权由宿主提供 | [feedback-variants](../tests/feedback-variants.browser.mjs) |

<a id="c31"></a>
## C31–C37 数据、编辑与对话

| 组件 | 实施工作包 | 当前示例 | 实施状态 | 重点验收 | 测试入口 |
| --- | --- | --- | --- | --- | --- |
| [C31](../index.html#C31) 列表与选择 | WP07 | 三条等高静态单选行、[千行虚拟多选与批量操作](../index.html?example=C31) | 已接入变体 | 按业务键多选、卡片与虚拟复用，离屏撤掉旧标记 | [collection-variants](../tests/collection-variants.browser.mjs) |
| [C32](../index.html#C32) 表格与排序 | WP07 | 表头与首列固定、排序和调宽 | 补验证 | 千行稳定排序、RTL 横滚与放大后首列交界 | [scroll-refraction](../tests/scroll-refraction.browser.mjs) |
| [C33](../index.html#C33) 分页 | WP07 | 三页点按、擦动、横拖、历史恢复、[长分页与跳转](../index.html?example=C33) | 已接入变体 | 长页码、跳页、迟到和失败时恢复原页 | [collection-variants](../tests/collection-variants.browser.mjs) |
| [C34](../index.html#C34) 拆分与调整 | WP07 | 限幅、预设、键盘、取消、[收起与恢复](../index.html?example=C34) | 已接入变体 | 可折叠分栏收起前还焦，再开恢复有效宽度 | [collection-variants](../tests/collection-variants.browser.mjs) |
| [C35](../index.html#C35) 拖拽排序 | WP07 | 握把重排、横滑、上下按钮与位置播报、[边缘滚动与取消](../index.html?example=C35) | 已接入变体 | 长列表边缘滚动只在抓取时运行，撤销还原 | [collection-variants](../tests/collection-variants.browser.mjs) |
| [C36](../index.html#C36) 编辑器浮条 | WP07 | 示例段落格式、收起及还焦、[画笔和选区工具](../index.html?example=C36) | 已接入变体 | 选区避让、白板书写冻结、过期命令失效 | [collection-variants](../tests/collection-variants.browser.mjs) |
| [C37](../index.html#C37) 对话工具 | WP04 | 分合、停点、拉动回弹、独立菜单 | 补验证 | 中途反向再开菜单，记录双键边缘和还焦 | [union-actions](../tests/union-actions.browser.mjs) |

<a id="c38"></a>
## C38–C49 选择与填写

| 组件 | 实施工作包 | 当前示例 | 实施状态 | 重点验收 | 测试入口 |
| --- | --- | --- | --- | --- | --- |
| [C38](../index.html#C38) 验证码输入 | WP06 | 原生单字段与分格玻璃外壳，粘贴或自动填充，聚焦对应格 | 复测 | 保留前导零，接受全角数字 | [fields](../tests/fields.browser.mjs) |
| [C39](../index.html#C39) 标签输入 | WP06 | 标签增删、改名与取消，支持中英文逗号和回车 | 复测 | 组合输入期间不抢回车 | [fields](../tests/fields.browser.mjs) |
| [C40](../index.html#C40) 评分 | WP06 | 可用键盘选择的星级组，切换星级，显示文字反馈 | 复测 | 无光效时保留选中形状 | [fields](../tests/fields.browser.mjs) |
| [C41](../index.html#C41) 颜色选择器 | WP06 | 色板、自绘调色区、色相条、HSB 和 HEX | 复测 | 非法值不覆盖上次结果 | [color](../tests/color.browser.mjs) |
| [C42](../index.html#C42) 滚轮时间选择 | WP06 | 小时、分钟两列和固定选择带，按步长滚动、拖动和点选 | 复测 | 取消拖动还原，支持键盘 | [fields](../tests/fields.browser.mjs) |
| [C43](../index.html#C43) 多选筛选器 | WP06 | 独立选择项和计数，切换或一键清空 | 复测 | 按原顺序提交 | [fields](../tests/fields.browser.mjs) |
| [C44](../index.html#C44) 数值与单位 | WP06 | 数字输入和单位列表，换算到基准量，保留小数 | 复测 | 空值不提交为零 | [fields](../tests/fields.browser.mjs) |
| [C45](../index.html#C45) 穿梭选择 | WP06 | 两栏选择清单，单项转移或整栏移动 | 复测 | 保留原有顺序和已选计数 | [fields](../tests/fields.browser.mjs) |
| [C46](../index.html#C46) 预约时段 | WP06 | 日期与时段两组选项，切换日期后重新校验空闲时段 | 复测 | 跳过已占用时段 | [fields](../tests/fields.browser.mjs) |
| [C47](../index.html#C47) 头像组与成员 | WP06 | 具名成员选择，活动成员显示身份与角色 | 复测 | 头像以外保留文字 | [fields](../tests/fields.browser.mjs) |
| [C48](../index.html#C48) 地址级联选择 | WP06 | 省、市、区县联动，上级改变时修正下级可用值 | 复测 | 不提交过期的下级地址 | [fields](../tests/fields.browser.mjs) |
| [C49](../index.html#C49) 密码强度 | WP06 | 原生密码框与等级提示，本地估计长度和字符种类 | 复测 | 不向镜片或事件复制输入值 | [fields](../tests/fields.browser.mjs) |

<a id="c50"></a>
## C50–C61 面板与快捷操作

| 组件 | 实施工作包 | 当前示例 | 实施状态 | 重点验收 | 测试入口 |
| --- | --- | --- | --- | --- | --- |
| [C50](../index.html#C50) 可拖动底部面板 | WP04 | 路线地图、把手和对话框，上拉展开、下拉收起或关闭 | 复测 | 可点把手、键盘切换和退出 | [surfaces](../tests/surfaces.browser.mjs) |
| [C51](../index.html#C51) 操作表 | WP04 | 菜单式对话框，收藏、创建副本、归档 | 复测 | 取消时不改变示例数据 | [surfaces](../tests/surfaces.browser.mjs) |
| [C52](../index.html#C52) 命令面板 | WP04 | 搜索框和命令列表，过滤后方向键导航、回车激活 | 复测 | Esc 退出，重命名还焦到输入框 | [surfaces](../tests/surfaces.browser.mjs) |
| [C53](../index.html#C53) 分享面板 | WP04 | 预览、文本与操作组，保存文件或复制本地文字 | 复测 | 剪贴板受限时可手动选择 | [surfaces](../tests/surfaces.browser.mjs) |
| [C54](../index.html#C54) 通知中心 | WP04 | 通知详情与未读计数，展开单条、批量已读 | 复测 | 保持可读的空状态 | [surfaces](../tests/surfaces.browser.mjs) |
| [C55](../index.html#C55) 多步向导 | WP04 | 分步选择和汇总，后退保留选项，完成后可重启 | 复测 | 当前位置使用数字表达 | [surfaces](../tests/surfaces.browser.mjs) |
| [C56](../index.html#C56) 轮播 | WP04 | 场景图和浮动控制条，横向轻扫、前后切换 | 复测 | 键盘选择两端，纵向滚动可用 | [surfaces](../tests/surfaces.browser.mjs) |
| [C57](../index.html#C57) 悬浮快捷按钮 | WP04 | 悬浮触发器与快捷项，展开后分别设置收藏、置顶和标记 | 复测 | Esc 或失焦时收起 | [surfaces](../tests/surfaces.browser.mjs) |
| [C58](../index.html#C58) 浮动工具坞 | WP04 | 图标导航与内容面板，联动切换内容和标签 | 复测 | 方向键与首尾定位 | [surfaces](../tests/surfaces.browser.mjs) |
| [C59](../index.html#C59) 图片预览 | WP04 | 预览对话框和浮动控制条，捏合、双击、缩放和平移 | 复测 | 按键缩放和复位 | [surfaces](../tests/surfaces.browser.mjs) |
| [C60](../index.html#C60) 手风琴 | WP04 | 一组可展开的标题，打开一个条目并关闭其余 | 复测 | 键盘移动焦点 | [surfaces](../tests/surfaces.browser.mjs) |
| [C61](../index.html#C61) 侧边检查器 | WP04 | 属性预览对话框，预览圆角、饱和度和应用改动 | 复测 | 取消时丢弃草稿 | [surfaces](../tests/surfaces.browser.mjs) |

<a id="c62"></a>
## C62–C72 内容与协作

| 组件 | 实施工作包 | 当前示例 | 实施状态 | 重点验收 | 测试入口 |
| --- | --- | --- | --- | --- | --- |
| [C62](../index.html#C62) 可折叠侧栏 | WP07 | 具名导航和详情区，收起为图标列，切换栏目更新详情 | 复测 | 保持可访问名称和当前选项 | [collection](../tests/collection.browser.mjs) |
| [C63](../index.html#C63) 通知徽标 | WP07 | 角标及读数，增加通知与全部已读 | 复测 | 归零隐藏角标，播报已读 | [collection](../tests/collection.browser.mjs) |
| [C64](../index.html#C64) 时间线 | WP07 | 进度节点与时间信息，选择节点可查看对应阶段 | 复测 | 阶段顺序和文字不依赖颜色 | [collection](../tests/collection.browser.mjs) |
| [C65](../index.html#C65) 树形选择 | WP07 | 可搜索的层级列表，过滤后展开匹配组，选择完整路径 | 复测 | 无结果有提示，清空可恢复 | [collection](../tests/collection.browser.mjs) |
| [C66](../index.html#C66) 对话输入 | WP07 | 本地消息列表与输入区，回车或点按添加预览气泡 | 复测 | 拒绝空白，不把文字解析为 HTML | [collection](../tests/collection.browser.mjs) |
| [C67](../index.html#C67) 旋钮 | WP07 | 带指针的原生范围输入，根据极角转动，避开跨越死区跳变 | 复测 | 取消恢复初始值，键盘可调 | [collection](../tests/collection.browser.mjs) |
| [C68](../index.html#C68) 趋势图 | WP07 | 折线图、读数和范围输入，拖动同步游标与日期 | 复测 | 读屏可获取日期和数值 | [collection](../tests/collection.browser.mjs) |
| [C69](../index.html#C69) 倒计时 | WP07 | 计时读数和进度条，按单调时钟更新，支持暂停与延长 | 复测 | 重置或卸载时清除定时器 | [collection](../tests/collection.browser.mjs) |
| [C70](../index.html#C70) 代码块 | WP07 | 代码、复制按钮和结果提示，复制保留缩进 | 复测 | 拒绝权限时选择代码供手动复制 | [collection](../tests/collection.browser.mjs) |
| [C71](../index.html#C71) 图片对比 | WP07 | 左右裁切和范围输入，按分界线位置采样黑白与彩色底图 | 复测 | 无光学时仍保留裁切和键盘 | [collection](../tests/collection.browser.mjs) |
| [C72](../index.html#C72) 操作引导 | WP07 | 步骤按钮和局部说明，逐步推进或直接选中，Esc 退出 | 复测 | 退出后可从头开始 | [collection](../tests/collection.browser.mjs) |

<a id="c73"></a>
## C73–C78 表单工具与信息展示

| 组件 | 实施工作包 | 当前示例 | 实施状态 | 重点验收 | 测试入口 |
| --- | --- | --- | --- | --- | --- |
| [C73](../index.html#C73) 文字配色对比度 | WP06 | 交换文字和底色，自动挑选字色 | 补验证 | 临界比值按原始精度计算，交换后数值不变 | [utilities](../tests/utilities.browser.mjs) |
| [C74](../index.html#C74) 每周重复 | WP06 | 日期多选、三次预览与 RRULE、[外层禁用与复位](../tests/component-state.browser.mjs) | 补验证 | 跨月、闰年和表单复位，空选择清除规则 | [utilities](../tests/utilities.browser.mjs) |
| [C75](../index.html#C75) 标签 | WP06 | 状态、选择、移除、按原顺序撤销和自适应收纳 | 补验证 | 读屏复核多次删除后的播报与焦点 | [tags](../tests/tags.browser.mjs) |
| [C76](../index.html#C76) 步骤条 | WP06 | 当前步骤、完成状态、返回与纵排 | 补验证 | 大字号下反向跳转时跟踪指示环 | [steps](../tests/steps.browser.mjs) |
| [C77](../index.html#C77) 行内警告 | WP06 | 状态提示、展开详情、关闭和恢复 | 补验证 | 在读屏环境检查消息优先级及重复播报 | [alert](../tests/alert.browser.mjs) |
| [C78](../index.html#C78) 详情列表 | WP06 | 主次信息折叠、复制确认和失败恢复 | 补验证 | 触屏复核复制被拒后手动选择路径 | [descriptions](../tests/descriptions.browser.mjs) |

## 公共能力

| 跨组工作 | 入口 | 验证位置 |
| --- | --- | --- |
| 材质与调度 · WP02、WP04、WP08 | `core/quality`、`glass`、`apps/lab/optical.ts` | 黑白标尺、复用单个画布、上下文丢失、主动降档。`tests/quality.test.mjs`、`tests/optics.browser.mjs` |
| 交付与验证 · WP00、WP09–WP11 | `tools/build.mjs`、`tools/consumer.mjs`、`tools/verify.mjs` | 依赖反例、独立离线安装、无 GPU 操作、窄屏字号与无障碍，`tests/contracts.test.mjs`、`tests/mobile.browser.mjs`、`tests/accessibility.browser.mjs`、`tools/performance.mjs` |

组件包提供标记生成器、样式、行为和核心规则。路由、合成音频、示例文稿、上传和重试模拟仅在画廊内运行。选择文件不会上传。

[C38–C78 接入示例](design/extended.md) · [C01–C37 采样范围](design/glass-coverage.md)
