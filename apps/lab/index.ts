import { galleryViewport } from './viewport.js'
import { galleryDesign } from './design.js'
import { galleryMotion, edgeMotion } from './reflow.js'
import { motionPlan } from '../../packages/dom/transitions.js'
import { seatCurve, revealCurve } from '../../packages/tokens/timing.js'
import { chrome } from './chrome.js'
import { glassAllowed, motionAllowed, watchMotion } from '../../packages/dom/preferences.js'
import { backdropLens, bindSpecular, bindRadiance } from '../../packages/components/basic.js'
import { accents } from './palette.js'
import { demos } from './demos.js'
import { catalog } from './studio-catalog.js'
import { setupScenes } from './studio.js'
import { gallerySearch } from './gallery-search.js'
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
  const directory = plate.querySelector('nav')!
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
      if (shown) {
        plate.scrollTop = 0
        directory.scrollTop = 0
      }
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

function applyFilter(items: HTMLElement[], results: Set<string> | undefined, active: number) {
  const sections = document.querySelectorAll<HTMLElement>('.lab-section')
  const together = active === -2 || search.value.trim() === '变体与联动'
  get('main').toggleAttribute('data-examples', together)
  const group = groups[active]
  items.forEach(el => {
    const matches = together ? !!exampleKeywords(el.id) : (!results || results.has(el.id))
    const hidden = !matches || (!!group && !group.ids.includes(Number(el.id.slice(1))))
    el.toggleAttribute('hidden', hidden)
    if (together && matches) el.dispatchEvent(new Event('lab-example'))
  })
  sections.forEach(el => {
    const visible = el.querySelectorAll('.lab-card:not([hidden])').length
    el.toggleAttribute('hidden', !visible)
    const total = el.querySelector('h2 small')!
    if (total.textContent !== String(visible)) total.textContent = String(visible)
  })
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
    applyFilter(items, control.render(), active)
    syncCategory(categories, active)
    showSpecimen()
    window.scrollTo(0, 0)
  }
  const close = drawer()
  const mark = selection()
  const select = (link:HTMLElement,update:()=>void)=>mark(link,()=>arrange(update))
  const showCard = (id: string) => { active = -1; search.value = id; apply() }
  catalog(signal, close, showCard)
  const reset = () => { active = -1; search.value = ''; apply() }
  const control = gallerySearch(search, demos, signal, close, () => { active = -1; apply() })
  const leaveScene = setupScenes(get('main'),signal,select,close,reset,control.clear)
  // Native fragment scrolling measures the current box, including any
  // transform. Land at the real anchor even during a filter change.
  const start = directory(signal,close,()=>{active=-1;search.value='';arrange(refresh,true)})
  categories.forEach(el => el.addEventListener('click', () => {
    active = Number(el.dataset.group)
    search.value = ''; close()
    select(el, refresh)
  }, { signal }))
  return () => { leaveEditor = start(mountGallery(demos, search, signal, design)) }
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
