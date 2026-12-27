import { requestFrame, cancelFrame } from '../../packages/dom/scheduler.js'
import { preferences as preferencesMedia, watchSystem } from '../../packages/dom/preferences.js'
import { scenery as bindScenery } from './scenery.js'
import { bindAdjust } from '../../packages/components/adjust.js'
import { navigationLens, travel, stopSurface, prepareOptics } from '../../packages/components/nav.js'
import { paneGlass, settingGlass } from './setting-glass.js'
import { monitor, type PressureFrame } from '../../packages/dom/pressure.js'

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

function glass(signal: AbortSignal) {
  const tint = get('tint') as HTMLInputElement
  const compare = get('compare') as HTMLAnchorElement
  compare.hidden = !root.hasAttribute('data-recording')
  if (!compare.hidden) compare.href = 'compare.html'
  get('no-recording').hidden = !compare.hidden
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
    tint.value = '50'
    tint.dispatchEvent(new Event('input'))
    cancelFrame(pending)
    paint()
  }, { signal })
  signal.addEventListener('abort', () => cancelFrame(pending), { once: true })
  return (tier: Tier) => {
    const opaque = root.dataset.solid === 'true' || root.dataset.contrast === 'true' ||
      matchMedia('(forced-colors: active)').matches ||
      !(CSS.supports('backdrop-filter','blur(1px)') || CSS.supports('-webkit-backdrop-filter','blur(1px)'))
    tint.disabled = tier === 'L0'
    get('material').textContent = {
      L0: opaque ? '实色轮廓，关闭透明效果和折射' : '仅模糊控件背景，保留清晰边界',
      L1: '背景柔化，底色随强调色和浓度变化',
      L2: '背景柔化，拖动时增强局部折射',
    }[tier]
    return opaque
  }
}

function appearance(signal: AbortSignal, apply: () => void) {
  const names = ['reduce', 'solid', 'contrast'] as const
  const check = (name: string) => get(name) as HTMLInputElement
  const requested = new URLSearchParams(location.search).get('theme')
  let theme = requested === 'dark' ? true : requested === 'light' ? false : undefined
  let applied = false
  function sync() {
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
    applied = true
    apply()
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
  }, { signal })
  watchSystem(refresh,signal)
  refresh()
}

function diagnosis(reason: string, frame: PressureFrame) {
  const ms = (n: number) => n.toFixed(1) + ' ms'
  return [
    reason, frame.input ? '连续输入' : '自主绘制',
    '刷新周期 ' + ms(frame.period), '帧间隔 ' + ms(frame.interval),
    '计入 ' + ms(frame.attributed), '上帧脚本 ' + ms(frame.work)
  ].join(' · ')
}

export function preferences(signal: AbortSignal, lens: (on: boolean, failure: () => void) => Promise<void>) {
  const scenery = get('scenery') as HTMLInputElement
  const params = new URLSearchParams(location.search)
  scenery.checked = params.get('glass') === '1'
  const preview = () => root.toggleAttribute('data-scenery', scenery.checked)
  preview()
  scenery.addEventListener('change', preview, { signal })
  const tier = params.get('tier')
  let requested: Tier = tier === 'L0' || tier === 'L1' || tier === 'L2' ? tier : scenery.checked ? 'L2' : 'L1'
  const describe = glass(signal)
  const buttons = Array.from(get('tiers').querySelectorAll<HTMLElement>('[data-grade]'))
  const move = navigationLens(get('tiers'), buttons, signal)
  const button = get('optics')
  function select(tier: Tier, reason = '') {
    requested = tier
    const { motion, solid, contrast } = root.dataset
    const assist = motion === 'reduce' || solid === 'true' || contrast === 'true'
    const active = assist ? 'L0' : tier
    root.dataset.tier = active
    const opaque = describe(active)
    buttons.forEach(el => el.setAttribute('aria-pressed', String(el.dataset.grade === active)))
    move(Number(active[1]))
    const optical = active === 'L2'
    if (active !== 'L0') prepareOptics()
    button.setAttribute('aria-disabled', String(assist))
    button.setAttribute('aria-pressed', String(optical))
    button.querySelector('span')!.textContent = assist ? '辅助模式' : optical ? '关闭增强' : '增强光学'
    button.setAttribute('aria-label', assist ? '查看辅助显示设置' : button.querySelector('span')!.textContent!)
    const descriptions = { L0: opaque ? '清晰轮廓' : '基础模糊', L1: '轻量玻璃', L2: '增强光学' }
    get('state').removeAttribute('title')
    get('state').textContent = active + ' · ' + (assist ? '辅助显示生效' : reason || descriptions[active])
    void lens(optical, () => {
      select('L1', '光学不可用')
      button.querySelector('span')!.textContent = '重试折射'
    })
  }
  panel(signal)
  appearance(signal, () => select(requested))
  bindScenery(signal)
  paneGlass(get('main'),signal)
  buttons.forEach(el => el.addEventListener('click', () => select(el.dataset.grade as Tier), { signal }))
  button.addEventListener('click', () => {
    if (button.getAttribute('aria-disabled') !== 'true') select(requested === 'L2' ? 'L1' : 'L2')
    else get('options').click()
  }, { signal })
  const status = get('state')
  const detailMessage = '绘制压力较高，暂时简化开关投影'
  monitor(signal, (base, frame) => {
    if (requested === 'L0') return
    select(base || requested === 'L1' ? 'L0' : 'L1', '已自动降档')
    status.title = diagnosis(base ? '单帧超限' : '持续超载',frame)
  }, (limited,frame) => {
    status.toggleAttribute('data-limited',limited)
    if (limited && frame) status.title = diagnosis(detailMessage,frame)
    else if (status.title.startsWith(detailMessage)) status.removeAttribute('title')
  })
}
