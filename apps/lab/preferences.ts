import type { Design } from '../../packages/tokens/config.js'
import { anchorMorph } from '../../packages/dom/morph.js'
import { motionAllowed, watchMotion } from '../../packages/dom/preferences.js'
import { seatCurve } from '../../packages/tokens/timing.js'
import { controlGlass } from './control-glass.js'
import { requestFrame, cancelFrame } from '../../packages/dom/scheduler.js'
import { preferences as preferencesMedia, watchSystem } from '../../packages/dom/preferences.js'
import { scenery as bindScenery } from './scenery-swatch.js'
import { bindAdjust } from '../../packages/components/adjust.js'
import { navigationLens, travel, stopSurface, prepareOptics } from '../../packages/components/nav.js'
import { paneGlass, settingGlass } from './setting-glass.js'
import { monitorOptics } from '../../packages/dom/pressure.js'

type Tier = 'L0' | 'L1' | 'L2'
const root = document.documentElement
const get = (name: string) => document.getElementById('lab-' + name)!
const flags = preferencesMedia()

function panel(signal: AbortSignal) {
  const trigger = get('options')
  const pop = get('settings')
  const glass = settingGlass(pop, signal)
  bindAdjust(pop, signal)
  let active = false
  function toggle(show: boolean) {
    if (active === show) return
    active = show
    trigger.setAttribute('aria-expanded', String(show))
    pop.inert = !show
    if (show) {
      anchorMorph(pop,trigger)
      pop.hidden = false
      glass(true)
      travel(pop, 'panel', true)
    } else {
      travel(pop, 'panel', false, () => {
        pop.hidden = true
        glass(false)
      })
    }
  }
  signal.addEventListener('abort', () => stopSurface(pop), { once: true })
  trigger.addEventListener('click', () => toggle(!active), { signal })
  document.addEventListener('keydown', e => {
    // A sticky trigger is already visible. Focusing its original flow
    // position can scroll the document again while the panel retreats.
    if (e.key === 'Escape' && active) { toggle(false); trigger.focus({preventScroll:true}) }
  }, { signal })
  function outside(e: Event) {
    if (!active || !(e.target instanceof Node)) return
    if (!pop.contains(e.target) && !trigger.contains(e.target)) toggle(false)
  }
  document.addEventListener('pointerdown', outside, { signal })
  document.addEventListener('focusin', outside, { signal })
}

function glass(signal: AbortSignal, initial=50) {
  const tint = get('tint') as HTMLInputElement
  const compare = get('compare') as HTMLAnchorElement
  const replay = root.hasAttribute('data-replay')
  if (replay) compare.href = 'Liquid-Glass-Drag-Frames.html'
  compare.hidden = !replay && !root.hasAttribute('data-comparison')
  let pending = 0
  function paint() {
    pending = 0
    root.style.setProperty('--vq-glass-tint', String(tint.valueAsNumber / 100))
    get('tint-value').textContent = tint.value + '%'
  }
  tint.addEventListener('input', () => {
    if (!pending) pending = requestFrame(paint)
  }, { signal })
  get('system').addEventListener('click', () => {
    tint.value = String(initial)
    tint.dispatchEvent(new Event('input'))
    cancelFrame(pending)
    paint()
  }, { signal })
  if (tint.valueAsNumber!==initial) {
    tint.value=String(initial)
    tint.dispatchEvent(new Event('input'))
    paint()
  }
  signal.addEventListener('abort', () => cancelFrame(pending), { once: true })
  return (tier: Tier) => {
    tint.disabled = tier === 'L0'
    get('material').textContent = {
      L0: '基础材质，保留轻量反馈，关闭折射和实时模糊',
      L1: '背景柔化，停下时保留边缘折射',
      L2: '背景柔化，拖动时增强局部折射',
    }[tier]
  }
}

function appearance(signal: AbortSignal, apply: () => void, design:Design) {
  const names = ['reduce', 'solid', 'contrast'] as const
  const check = (name: string) => get(name) as HTMLInputElement
  const requested = new URLSearchParams(location.search).get('theme') ?? design.theme
  let theme = requested === 'dark' ? true : requested === 'light' ? false : undefined
  let applied = false
  function sync() {
    design.theme = theme===undefined ? 'system' : theme ? 'dark' : 'light'
    const dark = theme ?? flags.dark.matches
    const policy = {
      theme: dark ? 'dark' : 'light',
      motion: check('reduce').checked ? 'reduce' : 'full',
      solid: String(check('solid').checked),
      contrast: String(check('contrast').checked || flags.forced.matches)
    }
    // Resetting the tint alone must not remount the active optical tier
    // or invalidate every glass surface through redundant root mutations.
    const changes = Object.entries(policy).filter(([name,value]) => root.dataset[name] !== value)
    if (applied && !changes.length) return
    for (const [name,value] of changes) root.dataset[name] = value
    get('theme').setAttribute('aria-pressed', String(dark))
    // Palette observers already repaint the active glass. Switching only
    // the theme shouldn't reselect the tier or reset its pressure policy.
    const select = !applied || changes.some(([name]) => name !== 'theme')
    applied = true
    if (select) apply()
  }
  function refresh() {
    for (const name of names) {
      const enforced = flags[name].matches || (name === 'contrast' && flags.forced.matches)
      check(name).disabled = enforced
      check(name).checked = enforced || check(name).dataset.manual === 'true'
    }
    sync()
  }
  for (const name of names) {
    check(name).addEventListener('change', () => {
      check(name).dataset.manual = String(check(name).checked)
      sync()
    }, { signal })
  }
  get('system').addEventListener('click', () => {
    for (const name of names) delete check(name).dataset.manual
    theme = undefined
    refresh()
  }, { signal })
  get('theme').addEventListener('click', () => {
    theme = root.dataset.theme !== 'dark'
    sync()
    const icon=get('theme').querySelector(theme?'svg:last-child':'svg:first-child')
    if(icon?.animate && motionAllowed()) watchMotion(icon.animate(
      [{rotate:theme?'-52deg':'48deg',scale:'.67'},{rotate:'0deg',scale:'1'}],{duration:264,easing:seatCurve}))
  }, { signal })
  watchSystem(refresh,signal)
  refresh()
}

// A late input can trigger a quality warning while a control owns the
// pointer. L0 stops the springs, so cross that boundary at a resting pose.
// There is no frame loop here. An explicit choice invalidates the request.
function afterInteraction(signal: AbortSignal, lower: () => void) {
  let pointer: number | undefined, timer = 0, pending = false, revision = 0
  function cancel() {
    pending = false
    revision++
    clearTimeout(timer)
  }
  function wait() {
    if (!pending) return
    clearTimeout(timer)
    const owner = ++revision
    if (pointer !== undefined) return
    timer = window.setTimeout(() => {
      const active = document.getAnimations().filter(a => {
        const end = a.effect?.getComputedTiming().endTime
        return typeof end === 'number' && end > 0 && end < 2400 &&
          (a.pending || a.playState === 'running')
      })
      if (!active.length) return lower()
      // A running animation may be paused after this sample. Keep the
      // deadline cancellable by another gesture or an explicit selection.
      timer = window.setTimeout(() => { if (owner === revision) lower() }, 2400)
      void Promise.allSettled(active.map(a => a.finished)).then(() => {
        if (owner === revision) wait()
      })
    }, 550)
  }
  const release = () => { pointer = undefined; wait() }
  const opts = { signal, capture:true, passive:true }
  document.addEventListener('pointerdown', e => {
    if (e.isPrimary) { pointer = e.pointerId; wait() }
  },opts)
  for (const type of ['pointerup','pointercancel'] as const)
    document.addEventListener(type,e => { if (e.pointerId === pointer) release() },opts)
  for (const type of ['keydown','click','scroll']) document.addEventListener(type,wait,opts)
  // Switching focus between controls during a grab also blurs the old control.
  // Listen only for the window itself losing focus.
  window.addEventListener('blur',release,{signal})
  signal.addEventListener('abort',cancel,{once:true})
  return { cancel, request() { if(!pending) { pending = true; wait() } } }
}

function exportDesign(signal:AbortSignal,design:Design,hold:HTMLInputElement,tier:()=>Tier) {
  get('export').addEventListener('click',()=>{
    design.tier=tier()
    design.tint=(get('tint') as HTMLInputElement).valueAsNumber
    design.holdOptics=hold.checked
    design.palette=(root.dataset.accent || 'system') as NonNullable<Design['palette']>
    const url=URL.createObjectURL(new Blob([JSON.stringify(design,null,2)+'\n'],{type:'application/json'}))
    const link=document.createElement('a')
    link.href=url
    link.download='viquard.config.json'
    link.click()
    window.setTimeout(()=>URL.revokeObjectURL(url),1000)
  },{signal})
}

// Fixed quality needs no pressure markers, trailing frames or profiler.
// Detach on re-lock so an earlier warning cannot affect the next lens.
function pressurePolicy(signal: AbortSignal, hold: HTMLInputElement, cancel: () => void, drop: (base: boolean) => void) {
  let adaptive: AbortController | undefined
  function refresh() {
    cancel()
    adaptive?.abort()
    adaptive = hold.checked ? undefined : new AbortController()
    if (adaptive) monitorOptics(adaptive.signal, () => hold.checked, drop)
  }
  signal.addEventListener('abort', () => adaptive?.abort(), { once:true })
  hold.addEventListener('change', refresh, {signal})
  refresh()
}

export function preferences(signal: AbortSignal, lens: (on: boolean, failure: () => void) => Promise<void>, design:Design) {
  const scenery = get('scenery') as HTMLInputElement
  scenery.checked = document.documentElement.hasAttribute('data-components') || new URLSearchParams(location.search).get('glass') === '1'
  const preview = () => root.toggleAttribute('data-scenery', scenery.checked)
  preview()
  scenery.addEventListener('change', preview, { signal })
  let requested: Tier = design.tier && design.tier!=='auto' ? design.tier : scenery.checked ? 'L2' : 'L1'
  panel(signal)
  const describe = glass(signal,design.tint)
  const buttons = Array.from(get('tiers').querySelectorAll<HTMLElement>('[data-grade]'))
  const move = navigationLens(get('tiers'), buttons, signal)
  const button = get('optics')
  const fallback = afterInteraction(signal, () => select('L0', '已自动降档'))
  function select(tier: Tier, reason = '') {
    fallback.cancel()
    requested = tier
    const { motion, solid, contrast } = root.dataset
    const assist = motion === 'reduce' || solid === 'true' || contrast === 'true'
    const active = assist ? 'L0' : tier
    if (root.dataset.tier !== active) root.dataset.tier = active
    describe(active)
    buttons.forEach(el => el.setAttribute('aria-pressed', String(el.dataset.grade === active)))
    move(Number(active[1]))
    const optical = active === 'L2'
    if (active !== 'L0') prepareOptics()
    button.setAttribute('aria-disabled', String(assist))
    button.setAttribute('aria-pressed', String(optical))
    button.querySelector('span')!.textContent = assist ? '辅助模式' : optical ? '关闭增强' : '增强光学'
    button.setAttribute('aria-label', assist ? '查看辅助显示设置' : button.querySelector('span')!.textContent!)
    const descriptions = { L0: '低负载模式', L1: '轻量玻璃', L2: '增强光学' }
    get('state').removeAttribute('title')
    get('state').textContent = active + ' · ' + (assist ? '辅助显示生效' : reason || descriptions[active])
    void lens(optical, () => {
      select('L1', '光学不可用')
      button.querySelector('span')!.textContent = '重试折射'
    })
  }
  appearance(signal, () => select(requested),design)
  bindScenery(signal)
  controlGlass(signal)
  paneGlass(get('main'),signal)
  buttons.forEach(el => el.addEventListener('click', () => select(el.dataset.grade as Tier), { signal }))
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-disabled') !== 'true') select(requested === 'L2' ? 'L1' : 'L2')
    else get('options').click()
  }, { signal })
  const hold = get('hold-optics') as HTMLInputElement
  hold.checked=design.holdOptics ?? true
  exportDesign(signal,design,hold,()=>requested)
  pressurePolicy(signal, hold, fallback.cancel, base => {
    if (requested === 'L1') fallback.request()
    else if (requested === 'L2') select(base ? 'L0' : 'L1', '已自动降档')
  })
}
