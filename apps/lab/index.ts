import { galleryViewport } from './viewport.js'
import { galleryDesign } from './design.js'
import { galleryMotion, edgeMotion, searchMotion } from './reflow.js'
import { seatCurve } from '../../packages/tokens/timing.js'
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
import { contentMotion, folderMotion, railMotion } from '../../packages/components/nav.js'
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
    button.title = hide ? '展开画廊侧栏' : '收起画廊侧栏'
    button.setAttribute('aria-label',button.title)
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

function directory(close: () => void, reveal: () => void) {
  const side = get('sidebar')
  side.querySelectorAll<HTMLElement>('.lab-disclose').forEach(button => {
    const list = document.getElementById(button.getAttribute('aria-controls')!)!
    const fold = folderMotion(button, list, signal)
    button.addEventListener('click', () => fold(button.getAttribute('aria-expanded') !== 'true'), { signal })
    list.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      fold(false)
      button.focus()
    }, { signal })
  })
  const links = side.querySelectorAll<HTMLAnchorElement>('.lab-directory a')
  const mark = () => {
    const target = location.hash.split('-')[0]
    for (const link of links) {
      if (link.hash === target) link.setAttribute('aria-current', 'location')
      else link.removeAttribute('aria-current')
    }
    const card = target && document.getElementById(target.slice(1))
    if (card && card.matches('.lab-card[hidden]')) {
      reveal()
      card.scrollIntoView({ block: 'start' })
    }
  }
  for (const link of links) link.addEventListener('click', e => {
    if (e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return
    const card = document.getElementById(link.hash.slice(1))!
    close()
    if (card.hidden || get('main').dataset.scene) reveal()
    for(const a of card.getAnimations())if(a.id==='vq-match'||a.id==='vq-swap')a.finish()
    card.focus({ preventScroll: true })
  }, { signal })
  window.addEventListener('hashchange', mark, { signal })
  mark()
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
  return (button: HTMLElement, update: () => void) => {
    const old = side.querySelector<HTMLElement>('.lab-nav[aria-pressed=true]')
    if (old === button || !old || !button.animate || !motionAllowed()) return update()
    const plate = button.querySelector('i')!
    const from=old.querySelector('i')!.getBoundingClientRect()
    stop()
    update()
    const to=plate.getBoundingClientRect()
    const delta=from.y-to.y+(from.height-to.height)/2
    if (side.inert || !from.width || !to.width || !to.height) return
    const x=from.x-to.x+(from.width-to.width)/2
    if (glassAllowed() && document.documentElement.dataset.tier==='L2') release=backdropLens(plate,to)
    const current=animation=plate.animate([
      { transform:'translate('+x+'px,'+delta+'px)',scale:from.width/to.width+' '+from.height/to.height },
      { scale:'0.995 ' + (1+Math.min(.093,Math.abs(delta)/1600)), offset:.47 },
      { transform:'none',scale:'1 1' },
    ], { duration: Math.min(312,155+9*Math.sqrt(Math.abs(delta))), easing: seatCurve })
    const finish=()=>{if (animation===current) stop()}
    void current.finished.then(finish,finish)
    watchMotion(current)
  }
}

function searchLabels(items: HTMLElement[]) {
  const aliases: Record<string, string> = { C10: '底部导航 顶部导航', C37: '胶囊 融合 分离 更多 玻璃 toolbar liquid glass menu',
    C23: '底部面板 弹出选择器 sheet popover', C13:'侧边栏 drawer sidebar 抽屉',
    C38:'OTP 一次性密码 短信校验码', C39:'tag 标签编辑', C40:'星级 打分', C41:'取色器 色板 调色板',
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
    el.hidden = !matches || (!!group && !group.ids.includes(Number(el.id.slice(1))))
    if (together && matches) el.dispatchEvent(new Event('lab-example'))
    if (!el.hidden) count++
  })
  sections.forEach(el => {
    const visible = el.querySelectorAll('.lab-card:not([hidden])').length
    el.hidden = !visible
    el.querySelector('h2 small')!.textContent = String(visible)
  })
  return count
}

function filter() {
  const items = Array.from(document.querySelectorAll<HTMLElement>('.lab-card'))
  const labels = searchLabels(items)
  const categories = document.querySelectorAll<HTMLElement>('#lab-sidebar [data-group]')
  const specimen = get('specimen') as HTMLInputElement
  let active = -1
  function showSpecimen() {
    get('hero').hidden = !specimen.checked || active !== -1 || !!search.value.trim()
  }
  specimen.addEventListener('change', () => {
    if (specimen.checked && (get('main').dataset.scene || active !== -1 || search.value.trim())) {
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
    leaveScene()
    const query = search.value.trim().toLowerCase()
    const group = groups[active]
    const count = applyFilter(items, labels, query, active)
    categories.forEach(b => b.setAttribute('aria-pressed', String(Number(b.dataset.group) === active)))
    get('title').textContent = active === -2 ? '变体与联动' : group?.title ?? '组件画廊'
    showSpecimen()
    search.parentElement!.classList.toggle('has-query', !!query)
    get('erase').hidden = !search.value
    get('results').hidden = !query
    get('empty').hidden = suggestions(get('results'),query,count) + count > 0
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
  directory(close,()=>{active=-1;search.value='';arrange(refresh,true)})
  categories.forEach(el => el.addEventListener('click', () => {
    active = Number(el.dataset.group)
    search.value = ''; close()
    select(el, refresh)
  }, { signal }))
  search.addEventListener('input', () => { active = -1; apply() }, { signal })
  get('clear').addEventListener('click', () => { search.value = ''; apply(); search.focus() }, { signal })
  searchControl(close, apply)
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
  search.addEventListener('focus', () => shape(true), { signal })
  toolbar.addEventListener('focusout', e => {
    if (e.relatedTarget !== search && e.relatedTarget !== cancel && e.relatedTarget !== erase) shape(false)
  }, { signal })
  cancel.addEventListener('pointerdown', e => e.preventDefault(), { signal })
  cancel.addEventListener('click', () => { leave(); get('open').focus({ preventScroll: true }) }, { signal })
  document.addEventListener('keydown', e => {
    if (e.isComposing || e.defaultPrevented) return
    if ((e.target === search || e.target === cancel || e.target === erase) && e.key === 'Escape') {
      e.preventDefault()
      leave()
      return
    }
    if (e.key !== '/' || e.altKey || e.metaKey || e.ctrlKey) return
    if (e.target instanceof Element && e.target.closest('input,textarea,select,[contenteditable]')) return
    e.preventDefault()
    close()
    if (get('main').dataset.scene) get('sidebar').querySelector<HTMLElement>('[data-group="-1"]')!.click()
    search.focus()
  }, { signal })
}

const design=galleryDesign(signal)
accents(signal,design.palette)
bindSpecular(document.body, signal)
bindRadiance(document.body, signal)
filter()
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
mountGallery(demos, search, signal, design)
galleryViewport(get('main'), signal)
window.addEventListener('pagehide', e => { if (!e.persisted) lifetime.abort() }, { signal })
document.documentElement.dataset.ready = 'true'
