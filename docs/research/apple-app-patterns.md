# Apple 原生应用与组件行为索引

范围以 [Apple 列出的 macOS 27 随附应用](https://support.apple.com/en-ie/guide/mac-help/mchl110b00b7/27/mac/27) 为准。逐项对应 69 个条目，保留 Apple 的英文应用名，另选 45 个 iPhone 操作主题，补充 Finder、Xcode 和 iPad 文件。地区、系统版本、可选安装和专业软件会改变实际可用的应用。链接为 Apple 的公开手册，少数手册按地区显示较早的版本。Tips 采用目录中该项本身的说明。

下表把手册里的任务与本项目的实现思路分开。手册能说明命令的位置、任务和结果。边框、颜色与布局同时参考用户给出的四张原图。动画时间为网页参数，原生录屏的适用范围见[历史动作对照](../design/ios27.md)。没有逐个启动这些应用实测动画。

## 设计判断

- [WWDC26 平台概览](https://developer.apple.com/videos/play/wwdc2026/102/?time=1363)与 [UIKit 更新](https://developer.apple.com/videos/play/wwdc2026/278/?time=558)用于检查复杂背景的可读性和栏位关系。当前用模糊压低背后的文字细节，把位移集中在边缘。控制区保留固定的文字颜色和足够底色。
- [Liquid Glass 材质](https://developer.apple.com/videos/play/wwdc2025/219/?time=544)与[设计体系](https://developer.apple.com/videos/play/wwdc2025/356/)用于区分内容面、检查器和悬浮操作。画廊、列表和正文使用稳定的底色。工具组共用一圈明暗边缘，状态变化落在组内的选中项。
- [AppKit 讲解](https://developer.apple.com/videos/play/wwdc2025/310/?time=931)、[工具栏](https://developer.apple.com/design/human-interface-guidelines/toolbars)与 [Finder 工具栏](https://support.apple.com/en-my/guide/mac-help/mchlp3011/mac)帮助决定工具分组、尺寸及溢出顺序。参考 [Xcode 27](https://developer.apple.com/videos/play/wwdc2026/258/)区分历史导航、当前文件和检查器。
- [上下文菜单](https://developer.apple.com/design/human-interface-guidelines/context-menus)和 [iPad 文件操作](https://support.apple.com/guide/ipad/modify-files-and-folders-ipad49b77901/ipados)用于设计对象级菜单、长按与独立展开箭头。画廊始终另设一个能直接点按的入口。
- [字体与层级](https://developer.apple.com/design/human-interface-guidelines/typography)用于区分窗口标题、分区标题、项目名、辅助信息和等宽数字。系统字族保留各平台替换能力。[实现和检查路径](../design/studio.md)列明实际尺寸。

## macOS 应用

| 应用与来源 | 手册中的任务 | 对画廊的启发或检查点 |
| --- | --- | --- |
| [Activity Monitor](https://support.apple.com/en-asia/guide/activity-monitor/actmntr1001/10.14/mac/15.0) | 按列标题排序 | C32 表头只保留一个当前排序列 |
| [AirPort Utility](https://support.apple.com/en-lamr/guide/aputility/aprt2700/mac) | 选择基站后编辑 | C17 先选对象再显示操作 |
| [Apple Games](https://support.apple.com/en-is/guide/games/devbdb12f8d7/1.0/mac/26) | 整理资料库 | C02 筛选和更多操作分开 |
| [App Store](https://support.apple.com/en-gb/guide/app-store/fir9b01adda3/mac) | 查看及更新项目 | C28 进行时在原位反馈 |
| [Audio MIDI Setup](https://support.apple.com/en-am/guide/audio-midi-setup/ams1010/mac) | 设备列表和参数面板 | 项目预览随当前文件变化 |
| [Automator](https://support.apple.com/en-mide/guide/automator/aut7cac58839/mac) | 按类别选择动作并编排 | C14 展开目录，C35 排序 |
| [Bluetooth File Exchange](https://support.apple.com/en-gb/guide/mac-help/mchle7fa9e15/27/mac/27) | 选择要发送的文件 | C27 保留标准选取入口 |
| [Books](https://support.apple.com/guide/books/create-custom-collections-ibkse71c34db/mac) | 从更多菜单加入收藏集 | 卡片可加入常用，移除只解除固定 |
| [Boot Camp Assistant](https://support.apple.com/en-ke/guide/bootcamp-assistant/bcmp173b3bf2/mac) | 安装流程的分步确认 | C22 将取消与确认分开 |
| [Calculator](https://support.apple.com/en-mide/guide/calculator/calc2bbb5464/mac) | 在数值旁选择单位 | C25 字段和所选值相邻 |
| [Calendar](https://support.apple.com/en-asia/guide/calendar/icl1010/mac) | 日期导航和切换视图 | C26 切月份、回到选中日 |
| [Chess](https://support.apple.com/en-ae/guide/chess/welcome/mac) | 调整棋盘外观 | 尺寸场景让同一配置立即可见 |
| [Clock](https://support.apple.com/en-me/guide/clock-mac/apdw7dec11e7/mac) | 选取城市查看时间 | C23 城市选择保留位置 |
| [ColorSync Utility](https://support.apple.com/en-ca/guide/colorsync-utility/csync004/mac) | 从工具栏选择色彩描述文件 | C12 模式命令靠拢 |
| [Console](https://support.apple.com/en-ca/guide/console/cnsl9b816dc1/mac) | 在日志中查找和清空 | 项目过滤框独立于编辑器 |
| [Contacts](https://support.apple.com/en-ie/guide/contacts/adrb3a846770/mac) | 列表命令的快捷键 | C31 支持键盘选择 |
| [Dictionary](https://support.apple.com/en-ie/guide/mac-help/mchl3983326c/27/mac/27) | 对选中文字执行查询 | 保留编辑区的原生文字菜单 |
| [Digital Color Meter](https://support.apple.com/en-ca/guide/digital-color-meter/welcome/mac) | 调节采样范围 | C04 值与把手同时更新 |
| [Directory Utility](https://support.apple.com/guide/directory-utility/open-directory-utility-diru75d3eaa7/7.0/mac/27) | 配置连接的专用工具 | 专用设置与常用操作分开 |
| [Disk Utility](https://support.apple.com/guide/disk-utility/view-all-devices-or-only-volumes-dskud6b39edb/mac) | 切换侧边栏层级 | 文件树按视图筛选 |
| [DVD Player](https://support.apple.com/en-ca/guide/dvd-player/dvdp1fe13dc6/mac) | 播放时的控制条 | C16 媒体命令同组 |
| [FaceTime](https://support.apple.com/en-eg/guide/facetime/fctmb53ce460/36/mac/27) | 通话中的音频操作 | 静音恢复既有音量 |
| [Find My](https://support.apple.com/en-afri/guide/findmy-mac/fmmc6c7ef383/mac) | 从列表定位设备 | C17 选中行与详情同步 |
| [Font Book](https://support.apple.com/en-ge/guide/font-book/fntbk1001/mac) | 预览字体和样式 | 字号调整保留预览 |
| [Freeform](https://support.apple.com/en-ie/guide/freeform/frfm6cb2dcdd/mac) | 通过检查器编排对象 | 文稿格式选项按任务分组 |
| [GarageBand](https://support.apple.com/en-tm/guide/garageband/gbndf553bab8/mac) | 不同类型的调节器 | 连续值、开关和步进使用各自输入逻辑 |
| [Grapher](https://support.apple.com/en-ae/guide/grapher/gcalcc1a10d2/mac) | 选取坐标轴后使用检查器 | 文稿先确认正在编辑的文字块 |
| [Home](https://support.apple.com/guide/home/overview-hmeb738f98cf/mac) | 切换配件及调节亮度 | C03 开关与 C04 连续轨道区别处理 |
| [Image Capture](https://support.apple.com/en-kz/guide/image-capture/imgcp1003/mac) | 选择和导入项目 | C27 选择、取消及重试 |
| [Image Playground](https://support.apple.com/en-bw/guide/mac-help/mchld5412d00/mac) | 选择生成风格 | 尺寸场景切换滤镜 |
| [iMovie](https://support.apple.com/en-ca/guide/imovie/movcab8cb6ef/mac) | 拖动分区边界 | C34 捕获拖动并保持最小宽度 |
| [iPhone Mirroring](https://support.apple.com/en-us/120421) | 从窗口边缘唤出操作 | C18 区分静止、滚动和靠边状态 |
| [Journal](https://support.apple.com/en-ge/guide/journal/dev153edfa89/mac) | 搜索条目或按日期查找 | C15 搜索与 C26 日历各自独立 |
| [Keynote](https://support.apple.com/en-lamr/guide/keynote/tan391376b09/mac) | 格式、动画和文稿检查器 | 右侧同一位置切换编辑任务 |
| [Magnifier](https://support.apple.com/en-ie/guide/mac-help/mchl65554f31/27/mac/27) | 放大并调整观察内容 | 大字和缩放时不缩小操作目标 |
| [Mail](https://support.apple.com/en-lb/guide/mail/mlhl6e39ca4a/mac) | 常用邮箱 | 侧栏常用区和完整目录分离 |
| [Maps](https://support.apple.com/en-ie/guide/maps/mps23f9c5bb1/mac) | 在侧边栏整理指南 | 收藏与普通选择分开 |
| [Messages](https://support.apple.com/en-gb/guide/messages/icht63900be6/14.0/mac/26) | 按住 Control 点按以固定会话 | 桌面右键添加到常用 |
| [Migration Assistant](https://support.apple.com/guide/mac-help/transfer-information-mac-computer-device-mh27921/mac) | 迁移内容的选择 | C07 显示全选和部分选中 |
| [Music](https://support.apple.com/guide/music/queue-your-songs-musb1e6d1c76/mac) | 安排下一首或放入队尾 | 音乐右键菜单和待播清单 |
| [News](https://support.apple.com/en-euro/guide/news/iph776e48d55/11.2/mac/26) | 关注与取消关注 | 收藏按钮按状态切换 |
| [Notes](https://support.apple.com/guide/notes/create-and-edit-notes-not9474646a9/mac) | 创建和编辑文本 | 编辑时保留光标与撤销 |
| [Numbers](https://support.apple.com/guide/numbers/show-or-hide-the-sidebar-tan95190244d/mac) | 显示或隐藏右侧检查器 | 面板关闭后画布扩展 |
| [Pages](https://support.apple.com/en-mide/guide/pages/tan0870f78aa/mac) | 切换格式栏和文稿栏 | 文稿检查器共享一个位置 |
| [Passwords](https://support.apple.com/guide/passwords/the-passwords-app-mchl901b1b95/mac) | 查看条目 | 敏感字段不作为玻璃背景采样源 |
| [Phone](https://support.apple.com/guide/phoneapp/view-and-delete-call-history-phn33a31c85/1.0/mac/27) | 查看和管理通话记录 | C31 区分选择和移除 |
| [Photo Booth](https://support.apple.com/en-ca/guide/photo-booth/pbhl9df7dfbb/mac) | 应用效果与恢复 | 尺寸场景可改滤镜和还原 |
| [Photos](https://support.apple.com/en-mide/guide/photos/pht5f5daeb1b/mac) | 用工具栏过滤照片 | 只看收藏与列表切换分开 |
| [Podcasts](https://support.apple.com/guide/podcasts/choose-which-podcasts-play-next-pod64adbf9aa/mac) | 下一首与加入队尾 | 音乐菜单两个命令分别入队 |
| [Preview](https://support.apple.com/en-mide/guide/preview/prvw7450efd7/mac) | 显示标记工具并添加批注 | C36 仅在需要编辑的区域显示浮条 |
| [Print Center](https://support.apple.com/en-ie/guide/mac-help/mchl33bd189d/27/mac/27) | 队列、暂停和删除 | 待播清单逐条删除或清空 |
| [QuickTime Player](https://support.apple.com/en-tm/guide/quicktime-player/-qtp6cee0761b/mac) | 浮动播放与音量控制 | 播放器保留核心命令，次级音量轻点打开 |
| [Reminders](https://support.apple.com/en-me/guide/reminders/remn19b3424c/mac) | 常用键盘命令 | 工具栏方向键、Home、End |
| [Safari](https://support.apple.com/guide/safari/tabs-ibrw1045/mac) | 标签页设置与页面切换 | C09 保持当前选择 |
| [Screen Sharing](https://support.apple.com/en-jo/guide/mac-help/mh14066/mac) | 在工具栏切换显示选项 | 切换型命令保留按下状态 |
| [Screenshot](https://support.apple.com/en-ie/guide/mac-help/mh26782/27/mac/27) | 当前工具决定可用选项 | 不适用的命令停用 |
| [Script Editor](https://support.apple.com/en-lamr/guide/script-editor/scpedt1010/mac) | 对脚本编辑结果排版 | 项目格式化只作用于 JSON 样本 |
| [Shortcuts](https://support.apple.com/en-au/guide/shortcuts-mac/apd84c576f8c/mac) | 在编辑器里从侧栏选择动作 | 项目文件树与编辑区分离 |
| [Stickies](https://support.apple.com/en-ca/guide/stickies/stk34871/mac) | 便笺折叠时保留标题 | C14 关闭时仅内容收回 |
| [Stocks](https://support.apple.com/en-euro/guide/stocks/std47222cd79/8.0/mac/27) | 管理多组自选列表 | C02 区分过滤和添加 |
| [System Information](https://support.apple.com/guide/system-information/welcome/mac) | 从系统报告查看详细信息 | C17 分类与明细分层 |
| [System Settings](https://support.apple.com/en-euro/guide/mac-help/mchl8d10839d/mac) | 按熟悉的词搜索设置 | 画廊同时匹配中英文与场景关键词 |
| [Terminal](https://support.apple.com/en-mide/guide/terminal/trml15652/mac) | 管理窗口组 | 保留会话中各场景独立状态 |
| [TextEdit](https://support.apple.com/en-ie/guide/textedit/txte313927e3/mac) | 标尺与段落设置 | 文稿缩进与行距按块调整 |
| [Tips](https://support.apple.com/en-ie/guide/mac-help/mchl110b00b7/27/mac/27) | 通过搜索打开提示 | 画廊搜索可以直达场景 |
| [TV](https://support.apple.com/en-sg/guide/tvapp-mac/atv7bf64f99/mac) | 从缩略图的更多菜单加入待看 | 封面和行尾提供同一组命令 |
| [Voice Memos](https://support.apple.com/en-mt/guide/voice-memos/vma2c8c0a040/mac) | 拖动播放选项调整参数 | 进度和音量使用不同状态 |
| [VoiceOver Utility](https://support.apple.com/en-lamr/guide/voiceover/vo28017/mac) | 按类别自定义旁白 | C13 侧栏与当前分类可用键盘操作 |
| [Weather](https://support.apple.com/en-gw/guide/weather-mac/apdw6e8e3a44/mac) | 编辑地点列表 | C35 移动条目并保留选择 |

## iPhone 操作主题

从 [iPhone 使用手册](https://support.apple.com/guide/iphone/welcome/27/ios/27)和应用的专项文档检查触屏语境。每个链接指向相应任务。下列分类用于检索，测试入口只列相近的交互。

| 主题 | 画廊检查入口 | Apple 资料 |
| --- | --- | --- |
| 拍摄模式与变焦 | C08 分段、C04 连续调节 | [相机](https://support.apple.com/guide/iphone/camera-basics-iph263472f78/26/ios/26)、[计算器](https://support.apple.com/en-au/guide/iphone/iph1ac0b5cc/27/ios/27)、[地图](https://support.apple.com/guide/iphone/set-your-location-and-map-view-iph10d7bdf26/42)、[放大器](https://support.apple.com/en-ie/guide/iphone/ipheed8d2fca/ios)、[图乐园](https://support.apple.com/en-euro/guide/iphone/iph0063238b5/ios) |
| 资料与集合 | C02 筛选、C31 单选（[多选设计](../design/component-variants.md#collections)）、C35 重排 | [钱包](https://support.apple.com/guide/iphone/manage-passes-cards-and-keys-iphbea35dbc4/27/ios/27)、[健康](https://support.apple.com/en-tm/guide/iphone/iphe3d379c32/ios)、[健身](https://support.apple.com/en-euro/guide/iphone/iph4c34a8a95/ios)、[Watch](https://support.apple.com/en-euro/guide/watch/apd65b3ed73d/27/watchos/27)、[文件](https://support.apple.com/guide/iphone/files-basics-iphe9d46e90f/ios)、[照片](https://support.apple.com/en-ie/guide/iphone/iph2e66e2f2c/ios)、[提醒事项](https://support.apple.com/guide/iphone/edit-and-organize-a-list-iph82596cb20/27/ios/27)、[快捷指令](https://support.apple.com/en-mide/guide/shortcuts/apd052072d68/ios)、[股市](https://support.apple.com/guide/iphone/manage-multiple-watchlists-iph4fff7afb5/ios)、[游戏](https://support.apple.com/guide/iphone/manage-your-game-library-iphd30bb117a/ios) |
| 内容详情和浏览 | C10 栏目切换、C17 列表返回、C18 边缘 | [Safari](https://support.apple.com/en-au/guide/iphone/iph3028ebf68/ios)、[信息](https://support.apple.com/en-am/guide/iphone/iphe9b48b89e/ios)、[手记](https://support.apple.com/en-euro/guide/iphone/iph6257be047/26/ios/26)、[邮件](https://support.apple.com/en-me/guide/iphone/iph376ef8aa3/ios)、[电话](https://support.apple.com/en-au/126076)、[天气](https://support.apple.com/en-ca/guide/iphone/ipha39110aad/27/ios/27)、[图书](https://support.apple.com/guide/iphone/read-books-iphc1af7c57/27/ios/27)、[查找](https://support.apple.com/en-mide/guide/iphone/iph09b087eda/27/ios/27)、[新闻](https://support.apple.com/guide/iphone/get-started-with-news-iph0a16d1e29/27/ios/27)、[电视](https://support.apple.com/guide/tvapp/add-and-manage-profiles-atvba197d343/web)、[提示](https://support.apple.com/guide/iphone/tips-iph3afc3b3fc/ios)、[通讯录](https://support.apple.com/en-us/111793)、[体育](https://support.apple.com/guide/apple-sports-app/manage-my-sports-apd53158ab1f/web) |
| 编辑与选择 | C07 勾选、C24 输入、C25 补全、C26 日期 | [翻译](https://support.apple.com/en-ae/guide/iphone/iphab4dcff1d/27/ios/27)、[显示与文字](https://support.apple.com/en-euro/guide/iphone/iphd6804774e/27/ios/27)、[时钟](https://support.apple.com/en-us/118444)、[备忘录](https://support.apple.com/en-euro/guide/iphone/iph92579feda/ios)、[日历](https://support.apple.com/en-asia/guide/iphone/iphfd1054569/ios)、[密码](https://support.apple.com/guide/iphone/use-passwords-iphd18e98624/27/ios/27)、[App Store](https://support.apple.com/en-by/guide/iphone/iph3dfd91de/27/ios/27)、[无边记](https://support.apple.com/guide/iphone/get-started-with-freeform-iphb86e84e2b/ios)、[预览](https://support.apple.com/en-ca/guide/iphone/iph73ca5c8e6/27/ios/27) |
| 播放与状态 | C03 开关、C05 范围、C16 播放、C20 浮层 | [测距仪](https://support.apple.com/en-euro/guide/iphone/iphbd435673d/ios)、[指南针](https://support.apple.com/guide/iphone/compass-iph1ac0b663/ios)、[音乐](https://support.apple.com/en-ca/guide/iphone/ipha4521ef7d/27/ios/27)、[家庭](https://support.apple.com/guide/iphone/control-accessories-iph0a717a8fd/27/ios/27)、[FaceTime](https://support.apple.com/en-euro/guide/iphone/iph7801d5771/ios)、[语音备忘录](https://support.apple.com/guide/iphone/play-it-back-iphebbd067ce/27/ios/27)、[播客](https://support.apple.com/guide/iphone/play-podcasts-on-iphone-iph3a22707a5/ios)、[iTunes Store](https://support.apple.com/en-ca/guide/iphone/iphad0b74838/ios) |

手机场景中，先测试单手点按与滚动的冲突，再测试长按后抬手、系统字号、编辑时软键盘与横竖屏变化。模拟触控的结果与实机验收分开记录。
