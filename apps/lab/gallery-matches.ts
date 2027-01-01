import { alternatives, exampleKeywords } from './examples.js'
import { groups } from './gallery.js'
import { scenes } from './studio-parts.js'
import type { Demo } from './types.js'

const aliases: Record<string, string> = {
  C01:'收藏 主操作 favorite', C02:'标签过滤 filter', C03:'通知 toggle', C04:'音量 拖动 volume',
  C05:'亮度 区间 brightness', C06:'数字 加减 spinbutton', C07:'复选 单选 半选 勾选', C08:'周期 分组',
  C09:'选项卡', C10:'底部导航 顶部导航 tabbar', C11:'路径 返回 顶部栏 navbar', C12:'分享 重命名',
  C13:'侧边栏 drawer 抽屉', C14:'目录树 details', C15:'查找 搜索框 搜索条 searchbar find',
  C16:'音频 音乐 audio music', C17:'主从页面 返回', C18:'固定表头', C19:'子菜单 右键 长按 context menu',
  C20:'弹出框 气泡', C21:'帮助 提示框 hint', C22:'弹窗 删除 alert modal', C23:'底部面板 弹出选择器 sheet popover',
  C24:'昵称 密码 备注 多行 文本框 输入框 input password textarea',
  C25:'城市 拼音 地区 自动完成 下拉框 select autocomplete dropdown', C26:'日历 时分 日期范围 calendar time datepicker',
  C27:'文件 上传 图片 upload', C28:'等待 取消 缩略图 骨架 loading spinner', C29:'归档 消息 snackbar',
  C30:'离线 空态 失败 错误 权限 retry', C31:'文档 选中行', C32:'表头 列宽 排序 文件 筛选 搜索 多选 行距 sort',
  C33:'上一页 下一页 圆点', C34:'分栏 比例 分隔条 resize', C35:'移动 章节 拖放 drag', C36:'加粗 斜体 下划线 格式 工具栏',
  C37:'胶囊 融合 分离 更多 玻璃 toolbar liquid glass menu', C38:'OTP 一次性密码 短信校验码',
  C39:'tag 标签编辑', C40:'星级 打分', C41:'取色器 拾色器 色板 调色板 选色 HEX HSV HSB 色相',
  C42:'时间选择器 滚筒', C43:'多项选择 多选框', C44:'换算器', C45:'穿梭框', C46:'预约时间',
  C47:'成员列表 用户组', C48:'级联选择器 省市区 cascader', C49:'安全度', C50:'抽屉 bottom drawer',
  C51:'操作菜单', C52:'快捷命令 全局搜索', C53:'分享菜单', C54:'通知栏', C55:'分步表单 步进向导',
  C56:'跑马灯 走马灯 swiper', C57:'悬浮按钮 FAB', C58:'程序坞', C59:'大图 图片查看器 lightbox',
  C60:'折叠面板', C61:'右侧栏 属性面板', C62:'侧边栏 sidebar 折叠导航', C63:'角标 红点 未读',
  C64:'物流 进度', C65:'目录树 树选择器', C66:'聊天 气泡 消息 chat', C67:'旋转控制 knob',
  C68:'折线图 数据可视化', C69:'计时器 timer', C70:'代码复制', C71:'前后对照 图片比较 before after',
  C72:'新手引导 漫游 onboarding', C73:'字色 文字颜色 背景色 WCAG AA 配色 对比度 contrast',
  C74:'重复日程 工作日 周末 RRULE 日历 预约 recurrence',
  C75:'Tag标签 标签组 状态标签 多选标签 标签删除 可关闭标签 标记 chips tags',
  C76:'步骤指示器 步骤导航 步骤进度 进度条 流程 stepper progress',
  C77:'警告 提醒 成功 错误 通知 横幅 行内消息 提示框 callout banner notice',
  C78:'描述列表 详细信息 详情 键值对 复制 属性 descriptions details'
}

const sceneTerms: Record<typeof scenes[number][0], string> = {
  music: '迷你播放器 右键菜单 上下文菜单 工具栏 Context Menu Player Toolbar Library',
  document: '模板 文字 检查器 检查面板 Inspector 格式 字体 工具栏 Toolbar Editor',
  project: '文件树 控制台 编辑器 Toolbar 工具栏 Console Editor',
  variants: '组件大小 配置 样式 右键菜单 Context Menu 工具栏 Toolbar Styles'
}

export interface GalleryMatch {
  id: string
  title: string
  detail: string
  kind: 'component' | 'example' | 'scene'
}

function terms(text: string): string[] {
  return text.normalize('NFKC').toLowerCase().replace(/\bc[\s_-]+(?=\d)/g, 'c')
    .match(/[a-z0-9]+|[\u3400-\u9fff]+/g) ?? []
}

function names(title: string, name: string) {
  return [title, title.replace(/与/g, ''), terms(name).join('')]
}

function component(demo: Demo, category: string) {
  const { id, title, name } = demo
  const extra = alternatives.get(id)
  const result: GalleryMatch = { id, title, detail:name, kind:'component' }
  const example: GalleryMatch | undefined = extra && {
    id, title, detail:exampleKeywords(id).trim(), kind:'example'
  }
  return {
    result, example, category, names:names(title, name),
    aliases:terms(aliases[id] ?? ''),
    extra:extra ? [...names(extra.title, extra.name), ...terms(example!.detail)] : []
  }
}

type Entry = ReturnType<typeof component>

function match(entry: Entry, words: string[], phrase: string) {
  let score = 0, variant = false
  for (const word of words) {
    if (/^c?\d+$/.test(word)) {
      if (Number(entry.result.id.slice(1)) !== Number(word.replace(/^c/, ''))) return
      continue
    }
    const hit = entry.names.some(name => name.startsWith(word)) ? 8 :
      entry.names.some(name => name.includes(word)) ? 6 :
      entry.aliases.includes(word) ? 4 : entry.aliases.some(key => key.includes(word)) ? 3 :
      entry.category.includes(word) ? 1 : 0
    if (!hit) {
      if (!entry.extra.some(key => key.includes(word))) return
      variant = true
    }
    score += hit || 2
  }
  // Exact names win across types. Keep the directory order on ties.
  if (entry.names.includes(phrase)) score += 100
  else if (entry.extra.includes(phrase)) score += 50
  return { result:variant ? entry.example! : entry.result, score }
}

export function galleryMatches(demos: Demo[]) {
  const lookup = new Map(demos.map(demo => [Number(demo.id.slice(1)), demo]))
  const components = groups.flatMap(group => group.ids.map(id =>
    component(lookup.get(id)!, group.title + ' ' + group.title.replace(/与/g, '') + ' 全部组件')))
  const entries: Entry[] = [...components, ...scenes.map(([id, title]): Entry => ({
    result:{ id, title, detail:'场景', kind:'scene' }, names:names(title, id),
    category:'应用场景 scene', aliases:terms(sceneTerms[id]), extra:[], example:undefined
  }))]
  return (query: string) => {
    if (query === '变体与联动') return components.flatMap(item => item.example ?? [])
    const words = [...new Set(terms(query))]
    if (!words.length) return []
    const phrase = words.join('')
    const ranked = entries.flatMap(entry => match(entry, words, phrase) ?? [])
    return ranked.sort((a,b) => b.score - a.score).map(item => item.result)
  }
}
