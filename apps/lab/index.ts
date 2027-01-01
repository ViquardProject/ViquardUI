import { galleryViewport } from './viewport.js'
import { galleryDesign } from './design.js'
import { galleryMotion, edgeMotion, searchMotion } from './reflow.js'
import { motionPlan } from '../../packages/dom/transitions.js'
import { seatCurve, revealCurve } from '../../packages/tokens/timing.js'
import { chrome } from './chrome.js'
import { glassAllowed, motionAllowed, watchMotion } from '../../packages/dom/preferences.js'
import { backdropLens, bindSpecular, bindRadiance } from '../../packages/components/basic.js'
import { accents } from './palette.js'
import { demos } from './demos.js'
import { catalog } from './studio-catalog.js'
import { suggestions, setupScenes } from './studio.js'
import { groups } from './gallery.js'
import { installLens } from './lens.js'
import { settingGlass } from './setting-glass.js'
import { preferences } from './preferences.js'
import { directory } from './gallery-route.js'
import { bindHints, contentMotion, railMotion } from '../../packages/components/nav.js'
import { exampleKeywords, mountGallery } from './examples.js'

const get = (id: string) => document.getElementById('lab-' + id)!
const search = get('search') as HTMLInputElement
const lifetime = new AbortController()
const { signal } = lifetime

function drawer() {
  const side = get('sidebar')
  const open = get('open')
  const screen = matchMedia('(max-width: 900px)')
  const main = get('main')
  const plate = side.querySelector<HTMLElement>('.lab-side-panel')!
  const glass = settingGlass(plate, signal)
  const hinge=edgeMotion(side,plate,open,signal)
  function toggle(shown: boolean, focus = true) {
    const wasOpen=side.classList.contains('open')
    side.classList.toggle('open', shown)
    if(shown) glass(true)
    hinge(shown,screen.matches && (wasOpen||shown),()=>{if(!shown)glass(false)})
    side.inert = screen.matches && !shown
    if (shown) {
      side.setAttribute('role', 'dialog')
      side.setAttribute('aria-modal', 'true')
    } else {
      side.removeAttribute('role')
      side.removeAttribute('aria-modal')
    }
    main.inert = shown
    get('skip').inert = shown
    open.setAttribute('aria-expanded', String(shown))
    document.body.style.overflow = shown ? 'hidden' : ''
    if (focus) {
      if (shown && plate.scrollTop) plate.scrollTop = 0
      ;(shown ? get('close') : open).focus({ preventScroll: true })
    }
  }
  toggle(false, false)
  open.addEventListener('click', () => toggle(true), { signal })
  get('close').addEventListener('click', () => toggle(false), { signal })
  get('backdrop').addEventListener('click', () => toggle(false), { signal })
  screen.addEventListener('change', () => {
    const focused = side.contains(document.activeElement)
    toggle(false, screen.matches && focused)
    if (!screen.matches && focused) {
      const focus = get('rail').getAttribute('aria-expanded') === 'false' ? get('rail') :
        side.querySelector<HTMLElement>('.lab-nav[aria-pressed=true]')
      focus?.focus({preventScroll:true})
    }
  }, { signal })
  side.addEventListener('keydown', e => {
    if (!screen.matches || e.defaultPrevented) return
    if (e.key === 'Escape') toggle(false)
    if (e.key !== 'Tab') return
    const first = get('close')
    const last = get('tiers').querySelector<HTMLElement>('[data-grade=L2]')!
    if (e.target !== (e.shiftKey ? first : last)) return
    e.preventDefault()
    const next = e.shiftKey ? last : first
    next.focus()
  }, { signal })
  return () => { if (side.classList.contains('open')) toggle(false) }
}

function desktopRail() {
  const button = get('rail')
  const side = get('sidebar')
  const main = get('main')
  const move = railMotion(signal)
  const screen = matchMedia('(min-width:901px)')
  let closed = new URLSearchParams(location.search).get('rail') === '0'
  function layout() {
    const hide = closed && screen.matches
    document.documentElement.toggleAttribute('data-collapsed',hide)
    if (screen.matches) {
      if (hide && side.contains(document.activeElement)) button.focus({ preventScroll: true })
      side.inert = hide
    }
    button.setAttribute('aria-expanded',String(!hide))
    button.dataset.vqTip = hide ? '展开画廊侧栏' : '收起画廊侧栏'
    button.setAttribute('aria-label',button.dataset.vqTip)
  }
  button.addEventListener('click', () => {
    const visible = [button, get('title')]
    if (!main.dataset.scene) {
      for (const item of main.querySelectorAll<HTMLElement>('.lab-section > h2, .lab-card')) {
        const box = item.getBoundingClientRect()
        if (box.top > innerHeight || visible.length >= 14) break
        if (box.bottom > 0) visible.push(item)
      }
    }
    closed = !closed
    move(visible, layout)
  },{signal})
  screen.addEventListener('change',layout,{signal})
  get('appearance').addEventListener('click',() => get('theme').click(),{signal})
  layout()
}

function selection() {
  let animation: Animation | undefined
  let release:(()=>void)|undefined
  const stop=()=>{
    animation?.cancel()
    release?.()
    animation=release=undefined
  }
  signal.addEventListener('abort',stop,{once:true})
  const side = get('sidebar')
  const list = side.querySelector('nav')!
  window.addEventListener('resize',stop,{signal})
  return (button: HTMLElement, update: () => void) => {
    const old = side.querySelector<HTMLElement>('.lab-nav[aria-pressed=true]')
    if (old === button) return update()
    if (!old || !button.animate || side.inert || !document.documentElement.dataset.ready || !motionAllowed()) {
      stop()
      return update()
    }
    const plate = button.querySelector('i')!
    const from = old.querySelector('i')!.getBoundingClientRect()
    const scroll = list.scrollTop
    stop()
    update()
    const to = plate.getBoundingClientRect()
    const {mode,duration} = motionPlan('selection',from,to,list.getBoundingClientRect(),scroll !== list.scrollTop)
    if (side.inert || mode === 'still') return
    const delta=from.y-to.y+(from.height-to.height)/2
    const x=from.x-to.x+(from.width-to.width)/2
    if (mode==='move' && glassAllowed() && document.documentElement.dataset.tier==='L2') release=backdropLens(plate,to)
    const frames=mode==='fade' ? [{opacity:.72},{opacity:1}] : [
      { transform:'translate('+x+'px,'+delta+'px)',scale:from.width/to.width+' '+from.height/to.height },
      { transform:'none',scale:'1 1' },
    ]
    const current=animation=plate.animate(frames, {duration,easing:mode==='move' ? seatCurve : revealCurve})
    current.id='vq-sidebar'
    const finish=()=>{if (animation===current) stop()}
    void current.finished.then(finish,finish)
    watchMotion(current)
  }
}

function searchLabels(items: HTMLElement[]) {
  const aliases: Record<string, string> = { C01:'收藏 主操作', C02:'标签过滤 filter', C03:'通知 toggle', C04:'音量 拖动', C05:'亮度 区间',
    C06:'数字 加减 spinbutton', C07:'复选 单选 半选 勾选', C08:'周期 分组', C09:'选项卡',
    C10: '底部导航 顶部导航', C11:'路径 返回 顶部栏', C12:'分享 重命名', C14:'目录树 details',
    C15:'查找', C16:'音频 音乐', C17:'主从页面 返回', C18:'固定表头', C19:'子菜单 右键 长按',
    C20:'弹出框', C21:'帮助', C22:'弹窗 删除 alert modal', C24:'昵称 密码 备注 多行 文本框 input password textarea',
    C25:'城市 拼音 地区 自动完成 下拉框 select autocomplete', C26:'日历 时分 日期范围 calendar time',
    C27:'文件 上传 图片 upload', C28:'等待 取消 缩略图 骨架 loading', C29:'归档 消息',
    C30:'离线 空态 失败 错误 权限 retry', C31:'文档 选中行', C32:'表头 列宽 排序 文件 筛选 搜索 多选 行距 sort', C33:'上一页 下一页 圆点',
    C34:'分栏 比例 分隔条 resize', C35:'移动 章节 拖放 drag', C36:'加粗 斜体 下划线 格式 工具栏',
    C73:'字色 文字颜色 背景色 WCAG AA 配色 对比度 contrast', C74:'重复日程 工作日 周末 RRULE 日历 预约 recurrence', C37: '胶囊 融合 分离 更多 玻璃 toolbar liquid glass menu',
    C23: '底部面板 弹出选择器 sheet popover', C13:'侧边栏 drawer sidebar 抽屉',
    C38:'OTP 一次性密码 短信校验码', C39:'tag 标签编辑', C40:'星级 打分', C41:'取色器 拾色器 色板 调色板 选色 HEX HSV HSB 色相',
    C42:'时间选择器 滚筒', C43:'多项选择 多选框', C44:'换算器', C45:'穿梭框', C46:'预约时间',
    C47:'成员列表 用户组', C48:'级联选择器 省市区 cascader', C49:'安全度', C50:'抽屉 bottom drawer',
    C51:'操作菜单', C52:'快捷命令 全局搜索', C53:'分享菜单', C54:'通知栏', C55:'步骤条 步进向导',
    C56:'跑马灯 走马灯 swiper', C57:'悬浮按钮 FAB', C58:'程序坞', C59:'大图 图片查看器 lightbox',
    C60:'折叠面板', C61:'右侧栏 属性面板', C62:'侧边栏 sidebar 折叠导航', C63:'角标 红点 未读',
    C64:'物流 进度', C65:'目录树 树选择器', C66:'聊天 气泡 消息 chat', C67:'旋转控制 knob',
    C68:'折线图 数据可视化', C69:'计时器 timer', C70:'代码复制', C71:'前后对照 图片比较 before after',
    C72:'新手引导 漫游 onboarding' }
  return items.map(item => (item.id + ' ' + item.querySelector('h3')!.textContent + ' ' +
    (aliases[item.id] ?? '') + exampleKeywords(item.id)).toLowerCase())
}

function applyFilter(items: HTMLElement[], labels: string[], query: string, active: number) {
  const sections = document.querySelectorAll<HTMLElement>('.lab-section')
  const together = active === -2 || query === '变体与联动'
  get('main').toggleAttribute('data-examples', together)
  const group = groups[active]
  let count = 0
  items.forEach((el, i) => {
    const matches = together ? !!exampleKeywords(el.id) : labels[i]!.includes(query)
    const hidden = !matches || (!!group && !group.ids.includes(Number(el.id.slice(1))))
    el.toggleAttribute('hidden', hidden)
    if (together && matches) el.dispatchEvent(new Event('lab-example'))
    if (!hidden) count++
  })
  sections.forEach(el => {
    const visible = el.querySelectorAll('.lab-card:not([hidden])').length
    el.toggleAttribute('hidden', !visible)
    const total = el.querySelector('h2 small')!
    if (total.textContent !== String(visible)) total.textContent = String(visible)
  })
  return count
}

function syncCategory(categories: NodeListOf<HTMLElement>, active: number) {
  categories.forEach(b => {
    const pressed = String(Number(b.dataset.group) === active)
    if (b.getAttribute('aria-pressed') !== pressed) b.setAttribute('aria-pressed', pressed)
  })
  const title = active === -2 ? '变体与联动' : groups[active]?.title ?? '组件画廊'
  if (get('title').textContent !== title) get('title').textContent = title
}

function filter() {
  let leaveEditor = () => {}
  const items = Array.from(document.querySelectorAll<HTMLElement>('.lab-card'))
  const labels = searchLabels(items)
  const categories = document.querySelectorAll<HTMLElement>('#lab-sidebar [data-group]')
  const specimen = get('specimen') as HTMLInputElement
  let active = -1
  function showSpecimen() {
    get('hero').toggleAttribute('hidden', !specimen.checked || active !== -1 || !!search.value.trim())
  }
  specimen.addEventListener('change', () => {
    if (specimen.checked && (!get('workbench').hidden || get('main').dataset.scene || active !== -1 || search.value.trim())) {
      search.value = ''
      active = -1
      apply()
    } else arrange(showSpecimen)
    if (get('options').getAttribute('aria-expanded') === 'true') get('options').click()
    get('options').focus({ preventScroll: true })
    // Inserting the specimen above the first card can anchor the old card
    // below the sticky toolbar. Expose the lens even when opened at the footer.
    if (specimen.checked) window.scrollTo({ top: 0, behavior: 'instant' })
  }, { signal })
  const arrange=galleryMotion(get('main'),signal)
  const apply=()=>arrange(refresh)
  function refresh() {
    leaveEditor()
    leaveScene()
    const query = search.value.trim().toLowerCase()
    const count = applyFilter(items, labels, query, active)
    syncCategory(categories, active)
    showSpecimen()
    search.parentElement!.classList.toggle('has-query', !!query)
    get('erase').toggleAttribute('hidden', !search.value)
    get('results').toggleAttribute('hidden', !query)
    get('empty').toggleAttribute('hidden', suggestions(get('results'),query,count) + count > 0)
    window.scrollTo(0, 0)
  }
  const close = drawer()
  const mark = selection()
  const select = (link:HTMLElement,update:()=>void)=>mark(link,()=>arrange(update))
  const showCard = (id: string) => { active = -1; search.value = id; apply() }
  catalog(signal, close, showCard)
  const reset = () => { active = -1; search.value = ''; apply() }
  const leaveScene = setupScenes(get('main'),signal,select,close,reset)
  // Native fragment scrolling measures the current box, including any
  // transform. Land at the real anchor even during a filter change.
  const start = directory(signal,close,()=>{active=-1;search.value='';arrange(refresh,true)})
  categories.forEach(el => el.addEventListener('click', () => {
    active = Number(el.dataset.group)
    search.value = ''; close()
    select(el, refresh)
  }, { signal }))
  search.addEventListener('input', () => { active = -1; apply() }, { signal })
  get('clear').addEventListener('click', () => { search.value = ''; apply(); search.focus() }, { signal })
  searchControl(close, apply)
  return () => { leaveEditor = start(mountGallery(demos, search, signal, design)) }
}

function searchControl(close: () => void, apply: () => void) {
  const toolbar = search.closest<HTMLElement>('.lab-toolbar')!
  const shape=searchMotion(toolbar,signal)
  const cancel = get('cancel-search')
  const erase = get('erase')
  search.parentElement!.addEventListener('click', event => {
    if (event.target instanceof Element && !event.target.closest('input,button')) search.focus()
  }, { signal })
  erase.addEventListener('pointerdown', e => e.preventDefault(), { signal })
  erase.addEventListener('click', () => { search.value = ''; apply(); search.focus() }, { signal })
  const leave = () => {
    shape(false)
    search.value = ''
    apply()
    search.blur()
  }
  search.addEventListener('keydown', event => {
    if (event.key !== 'Enter' || event.isComposing || !search.value.trim()) return
    const result = document.querySelector<HTMLAnchorElement>('.lab-card:not([hidden]) .lab-source, #lab-results a')
    if (!result) return
    event.preventDefault()
    shape(false)
    result.click()
  }, { signal })
  search.addEventListener('focus', () => shape(true), { signal })
  toolbar.addEventListener('focusout', e => {
    if (e.relatedTarget !== search && e.relatedTarget !== cancel && e.relatedTarget !== erase) shape(false)
  }, { signal })
  cancel.addEventListener('pointerdown', e => e.preventDefault(), { signal })
  cancel.addEventListener('click', () => { leave(); get('open').focus({ preventScroll: true }) }, { signal })
  document.addEventListener('keydown', e => {
    if (e.isComposing || e.defaultPrevented || get('workbench').hasAttribute('data-zoom')) return
    if ((e.target === search || e.target === cancel || e.target === erase) && e.key === 'Escape') {
      e.preventDefault()
      leave()
      return
    }
    if (e.key !== '/' || e.altKey || e.metaKey || e.ctrlKey) return
    if (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]')) return
    if (document.querySelector('dialog[open],[aria-modal=true]')) return
    e.preventDefault()
    close()
    if (get('main').dataset.scene) get('sidebar').querySelector<HTMLElement>('[data-group="-1"]')!.click()
    search.focus()
  }, { signal })
}

const design=galleryDesign(signal)
accents(signal,design.palette)
bindHints(document.body,signal)
bindSpecular(document.body, signal)
bindRadiance(document.body, signal)
const startGallery = filter()
desktopRail()
const lens = installLens(signal)
preferences(signal, lens.enableLens, design)
chrome(signal)
if (new URLSearchParams(location.search).get('specimen') === 'glass' ||
    document.documentElement.hasAttribute('data-showcase')) lens.open()
if (new URLSearchParams(location.search).get('specimen') === 'pull') get('specimen').click()
// Resolve system preferences and the startup tier before enabling indicator travel.
const tiers = get('tiers')
tiers.addEventListener('click', () => tiers.toggleAttribute('data-interactive', true),
  { signal, capture: true, once: true })
startGallery()
galleryViewport(get('main'), signal)
window.addEventListener('pagehide', e => { if (!e.persisted) lifetime.abort() }, { signal })
document.documentElement.dataset.ready = 'true'
