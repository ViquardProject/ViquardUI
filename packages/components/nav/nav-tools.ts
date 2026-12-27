import { localPixels } from '../../tokens/budget.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { menu } from './nav-popup.js'

function keyboardPoint(trigger: HTMLElement, point: (x:number, y:number) => void) {
  const box = trigger.getBoundingClientRect()
  point(box.left, box.bottom)
}

/** Focus stays in the menu, but holding a finger still must not highlight the first command. */
function touchFeedback(trigger: HTMLElement, panel: HTMLElement, signal: AbortSignal) {
  const keyboard = () => panel.removeAttribute('data-held')
  for (const node of [panel,trigger]) node.addEventListener('keydown',keyboard,{signal,capture:true})
  trigger.addEventListener('click',keyboard,{signal,capture:true})
  signal.addEventListener('abort',keyboard,{once:true})
  return (held: boolean) => panel.toggleAttribute('data-held',held)
}

/** Keep text editing and native selection intact. The disclosure is also a one-tap alternative. */
export function contextMenu(target: HTMLElement, trigger: HTMLElement, panel: HTMLElement,
  signal: AbortSignal, action: (key: string) => void) {
  const show = menu(trigger, panel, signal, action)
  target.setAttribute('data-vq-context-target','')
  const eligible = (el: EventTarget | null) => el instanceof Element &&
    !panel.contains(el) && !el.closest('input,textarea,select,[contenteditable],a[href],[data-native-menu]')
  const feedback = touchFeedback(trigger,panel,signal)
  let press: PointerEvent | undefined
  let timer = 0
  let suppress = 0
  const cancel = () => { clearTimeout(timer); press = undefined }
  function point(x: number, y: number, held = false) {
    feedback(held)
    cancel()
    if (trigger.getAttribute('aria-expanded') !== 'true') show(x, y)
  }
  target.addEventListener('contextmenu', e => {
    if (e.defaultPrevented || !eligible(e.target)) return
    e.preventDefault()
    const touch = !!press || 'pointerType' in e && e.pointerType === 'touch'
    if (touch) suppress = performance.now() + 850
    if (!e.clientX && !e.clientY) keyboardPoint(trigger,point)
    else point(e.clientX, e.clientY, touch)
  }, { signal })
  target.addEventListener('keydown', e => {
    if (e.defaultPrevented || !eligible(e.target)) return
    if (e.key !== 'ContextMenu' && !(e.key === 'F10' && e.shiftKey)) return
    e.preventDefault()
    keyboardPoint(trigger,point)
  }, { signal })
  target.addEventListener('pointerdown', e => {
    cancel()
    suppress = 0
    if (e.pointerType !== 'touch' || !e.isPrimary || !eligible(e.target)) return
    press = e
    timer = window.setTimeout(() => {
      suppress = performance.now() + 850
      point(e.clientX, e.clientY, true)
    }, 460)
  }, { signal, passive: true })
  target.addEventListener('pointermove', e => {
    if (press && (e.pointerId !== press.pointerId ||
      Math.hypot(e.clientX - press.clientX, e.clientY - press.clientY) > 9)) cancel()
  }, { signal, passive: true })
  for (const name of ['pointerup','pointercancel','pointerleave','lostpointercapture']) {
    target.addEventListener(name, cancel, { signal })
  }
  target.addEventListener('touchend', e => {
    if (suppress && e.cancelable && eligible(e.target)) e.preventDefault()
  }, {capture:true, passive:false, signal})
  target.addEventListener('click', e => {
    if (e.detail && performance.now() < suppress && eligible(e.target)) {
      e.preventDefault()
      e.stopImmediatePropagation()
      suppress = 0
    }
  }, { capture: true, signal })
  signal.addEventListener('abort', () => { cancel(); target.removeAttribute('data-vq-context-target') }, { once: true })
  return show
}

type Button = HTMLButtonElement
const actions = (node: HTMLElement) => Array.from(node.querySelectorAll<Button>('button'))

function arrows(bar: HTMLElement, signal: AbortSignal) {
  const enabled = () => actions(bar).filter(b => !b.closest(':disabled,[hidden],[inert],[aria-disabled=true]'))
  const mark = (focus?: Element | null) => {
    const buttons = enabled()
    const active = buttons.find(b => b === focus) ?? buttons.find(b => !b.tabIndex) ?? buttons[0]
    for (const b of actions(bar)) b.tabIndex = b === active ? 0 : -1
  }
  bar.addEventListener('focusin', e => { if (e.target instanceof HTMLButtonElement) mark(e.target) }, { signal })
  bar.addEventListener('keydown', e => {
    if (e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return
    const buttons = enabled()
    const i = buttons.findIndex(button => button === e.target)
    if (i < 0) return
    const dir = getComputedStyle(bar).direction === 'rtl' ? -1 : 1
    const n = buttons.length
    const next = { Home: 0, End: n - 1, ArrowLeft: (i + n - dir) % n, ArrowRight: (i + n + dir) % n }
    if (!Object.prototype.hasOwnProperty.call(next, e.key)) return
    e.preventDefault()
    buttons[next[e.key as keyof typeof next]]?.focus()
  }, { signal })
  const observer = new MutationObserver(() => mark(document.activeElement))
  observer.observe(bar,{subtree:true,childList:true,attributeFilter:['disabled','hidden','inert','aria-disabled']})
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true})
  mark()
  return mark
}

function overflowMenu(groups: HTMLElement[], more: Button, panel: HTMLElement, signal: AbortSignal) {
  const buttons = new Map<string, Button>()
  const sync = () => {
    if (more.getAttribute('aria-expanded') === 'true') return
    panel.replaceChildren()
    buttons.clear()
    for (const group of groups) {
      if (!group.hidden) continue
      let divider = !!buttons.size
      for (const btn of actions(group)) {
        const row = document.createElement('button')
        row.type = 'button'
        row.tabIndex = -1
        row.setAttribute('role','menuitem')
        row.disabled = btn.matches(':disabled,[aria-disabled=true]')
        row.dataset.value = String(buttons.size)
        row.textContent = btn.getAttribute('aria-label') || btn.textContent
        if (btn.firstElementChild instanceof SVGElement) row.prepend(btn.firstElementChild.cloneNode(true))
        row.toggleAttribute('data-section',divider)
        divider = false
        buttons.set(row.dataset.value,btn)
        panel.append(row)
      }
    }
  }
  for (const type of ['click','keydown']) more.addEventListener(type, sync, { signal, capture: true })
  menu(more, panel, signal, key => buttons.get(key)?.click())
}

function liveTools(bar: HTMLElement, area: number) {
  bar.toggleAttribute('data-live', area > 0 && area * (devicePixelRatio || 1) ** 2 <= localPixels.toolbar)
}

function bindSingleRow(bar: HTMLElement, groups: HTMLElement[], mark: ReturnType<typeof arrows>, signal: AbortSignal) {
  const fit = () => {
    const size = groups.reduce((sum,g) => sum + (g.offsetWidth + 18) * (g.offsetHeight + 18),0)
    liveTools(bar,size)
    mark(document.activeElement)
  }
  const resize = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(fit) : undefined
  groups.forEach(group => resize?.observe(group))
  if (groups.length) {
    window.addEventListener('resize', fit, { signal })
    signal.addEventListener('abort', () => resize?.disconnect(), { once: true })
    fit()
  }
  return fit
}

/** Priorities are retained from high to low. Overflow is an actual menu of the same commands. */
export function toolbar(bar: HTMLElement, signal: AbortSignal, panel?: HTMLElement) {
  bar.setAttribute('role', 'toolbar')
  const mark = arrows(bar, signal)
  const groups = Array.from(bar.querySelectorAll<HTMLElement>(':scope > [data-priority]'))
  const more = bar.querySelector<Button>('[data-overflow]')
  if (!panel || !more || !groups.length) return bindSingleRow(bar, groups, mark, signal)
  overflowMenu(groups, more, panel, signal)
  const sorted = [...groups].sort((a,b) => Number(a.dataset.priority) - Number(b.dataset.priority))
  let last = ''
  function fit() {
    const width = bar.clientWidth
    if (!width || !more) return
    const before = document.activeElement
    // Measure intrinsic sizes in one read phase, no per-command layout loop.
    for (const group of groups) group.hidden = false
    more.hidden = false
    const gap = parseFloat(getComputedStyle(bar).columnGap) || 0
    const widths = new Map(groups.map(group => [group,group.offsetWidth + gap]))
    const area = groups.map(group => ((widths.get(group) ?? 0) + 18) * (group.offsetHeight + 18))
    let used = [...widths.values()].reduce((a,b) => a + b, 0) - gap
    const overflow = used > width
    if (overflow) used += more.offsetWidth + gap
    let cut = 0
    while (used > width && cut < sorted.length) used -= widths.get(sorted[cut++]!)!
    for (let i = 0; i < cut; i++) sorted[i]!.hidden = true
    more.hidden = !overflow
    const sum = groups.reduce((cost,group,i) => cost + (group.hidden ? 0 : area[i]!),0)
    liveTools(bar,sum)
    const key = cut + '/' + overflow
    if (last !== key && more.getAttribute('aria-expanded') === 'true') more.click()
    last = key
    mark(before)
    if (before && bar.contains(before) && before.closest('[hidden]')) actions(bar).find(b => b.tabIndex === 0 && !b.closest('[hidden]'))?.focus()
  }
  fit()
  let pending = 0
  const schedule = () => {
    if (!pending) pending = requestFrame(() => { pending = 0; fit() })
  }
  const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(schedule) : undefined
  observer?.observe(bar)
  window.addEventListener('resize', schedule, {signal})
  signal.addEventListener('abort', () => { observer?.disconnect(); cancelFrame(pending) }, {once: true})
  return fit
}
