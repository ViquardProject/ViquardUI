import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { folderExit, foldRail } from './nav-rail.js'
import { modalExit } from '../../dom/presence.js'
import { expandSheet } from '../../core/nav.js'
import { motion } from '../../tokens/index.js'
import { pickerCommands, placePicker, surface } from './nav-popup.js'

export function modal(trigger: HTMLElement, panel: HTMLDialogElement, signal: AbortSignal): void {
  modalExit(panel, signal)
  trigger.addEventListener('click', () => {
    if (panel.open) return
    panel.returnValue = ''
    panel.showModal()
    if (panel.classList.contains('vq-nav-confirm')) surface(panel)
    trigger.setAttribute('aria-expanded', 'true')
    panel.querySelector<HTMLElement>('[data-safe]')?.focus({ preventScroll: true })
  }, { signal })
  window.addEventListener('resize', () => {
    if (panel.open && panel.classList.contains('vq-nav-confirm')) surface(panel)
  }, { signal })
  panel.addEventListener('close', () => {
    if (panel.open) return
    trigger.setAttribute('aria-expanded', 'false')
    if (trigger.isConnected && !trigger.hidden) trigger.focus({ preventScroll: true })
  }, { signal })
  signal.addEventListener('abort', () => {
    if (panel.open) panel.close()
  }, { once: true })
}

/** 只在打开时读取一次详情位置。离场图层没有可点击或可聚焦的副本。 */
function presentFolders(panel: HTMLDialogElement, trigger: HTMLButtonElement,
  back: HTMLButtonElement | null, signal: AbortSignal): void {
  const detail = trigger.parentElement!
  const departed = panel.querySelector<HTMLElement>('[data-depart]')
  let origin = trigger
  let down = -Infinity
  for (const control of [trigger, back]) {
    if (!control) continue
    control.addEventListener('pointerdown', () => { down = performance.now() }, { signal })
    control.addEventListener('click', event => {
      if (panel.open || control.hidden) return
      origin = control
      if (departed) {
        const box = detail.getBoundingClientRect()
        const lift = control === trigger && event.detail ? Math.max(0, 132 - (performance.now() - down)) : 0
        const scale = lift ? trigger.getBoundingClientRect().width / Math.max(1, trigger.offsetWidth) : 1
        panel.style.setProperty('--vq-file-top', box.top + 'px')
        panel.style.setProperty('--vq-file-width', box.width + 'px')
        panel.style.setProperty('--vq-side-delay', Math.round(lift) + 'ms')
        panel.style.setProperty('--vq-file-lift', String(scale))
        panel.toggleAttribute('data-from-back', control === back)
        departed.dataset.file = detail.querySelector('strong')?.textContent ?? ''
        departed.dataset.label = trigger.textContent ?? ''
      }
      panel.showModal()
      trigger.setAttribute('aria-expanded', 'true')
      panel.querySelector<HTMLElement>('[data-safe]')?.focus({ preventScroll: true })
    }, { signal })
  }
  panel.addEventListener('close', () => {
    if (panel.open) return
    trigger.setAttribute('aria-expanded', 'false')
    if (origin.isConnected && !origin.hidden) origin.focus({ preventScroll: true })
  }, { signal })
  signal.addEventListener('abort', () => { if (panel.open) panel.close() }, { once: true })
}

/** 移动同一棵导航子树，避免两个响应式实例共享焦点和路由。 */
export function drawer(root: HTMLElement, signal: AbortSignal): void {
  const slot = root.querySelector<HTMLElement>('[data-dock]')
  const side = slot?.querySelector('nav')
  const panel = root.querySelector('dialog')
  const trigger = root.querySelector<HTMLButtonElement>('[aria-haspopup="dialog"]')
  const back = root.querySelector<HTMLButtonElement>('[data-back]')
  if (!slot || !side || !panel || !trigger) return
  const size = matchMedia('(max-width: 700px)')
  const toggle = root.querySelector<HTMLElement>('[data-fold-rail]')
  const switchRail = toggle && foldRail(slot, toggle, signal)
  const leave = folderExit(panel, signal)
  const adapt = () => {
    const focused = document.activeElement
    trigger.hidden = !size.matches
    if (back) back.hidden = !size.matches
    slot.hidden = size.matches
    switchRail?.(size.matches)
    if (size.matches) {
      const index = panel.querySelector('[data-index]') ?? panel
      index.append(side)
      if (side.contains(focused) || focused === toggle) trigger.focus({ preventScroll: true })
    } else {
      const restoring = panel.open || focused === trigger || focused === back
      if (panel.open) panel.close()
      slot.append(side)
      if (slot.inert && (restoring || side.contains(focused))) toggle?.focus({ preventScroll: true })
      else if (focused instanceof HTMLElement && side.contains(focused)) focused.focus({ preventScroll: true })
      else if (restoring) side.querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true })
    }
  }
  presentFolders(panel, trigger, back, signal)
  side.addEventListener('keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || !(event.target instanceof HTMLButtonElement)) return
    const items = Array.from(side.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
    const index = items.indexOf(event.target)
    const next: Record<string, number> = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }
    const target = next[event.key]
    if (typeof target !== 'number') return
    event.preventDefault()
    items[(target + items.length) % items.length]?.focus()
  }, { signal })
  side.addEventListener('click', event => {
    const button = event.target instanceof Element && event.target.closest('button')
    if (!button || panel.hasAttribute('data-returning')) return
    side.querySelector('[aria-current]')?.removeAttribute('aria-current')
    button.setAttribute('aria-current', 'page')
    if (panel.open) leave()
  }, { signal })
  size.addEventListener('change', adapt, { signal })
  adapt()
}

interface Drag {
  id: number
  x: number
  y: number
  start: number
  time: number
  previous: number
  speed: number
  distance: number
  yLimit: number
  active: boolean
}

/** CSS px，使用松开时的最后坐标。停顿超过 80 ms 或倒退的时戳不能贡献速度。 */
function sample(drag: Drag, event: PointerEvent): void {
  const dt = event.timeStamp - drag.time
  if (dt > 80 || dt < 0) drag.speed = 0
  else if (dt > 0 && event.clientY !== drag.previous) drag.speed = (event.clientY - drag.previous) / dt
  if (event.clientY !== drag.previous) drag.time = event.timeStamp
  drag.previous = event.clientY
  drag.distance = Math.max(0, Math.min(drag.start + event.clientY - drag.y, Math.max(drag.start, drag.yLimit)))
}

/** 捕获当前可见的平移量，避免在展开或回收途中按住把手时跳到目标锚点。 */
function sheetOffset(panel: HTMLDialogElement) {
  return Math.max(0, panel.getBoundingClientRect().top - (window.visualViewport?.offsetTop ?? 0) - 12)
}

const flights = new WeakMap<HTMLDialogElement, Animation>()

function rest(panel: HTMLDialogElement) {
  flights.delete(panel)
  panel.removeAttribute('data-enter')
  panel.removeAttribute('data-grab')
  panel.removeAttribute('data-landing')
  panel.style.removeProperty('--vq-shift')
}

function finishFlight(panel: HTMLDialogElement, animation: Animation | undefined) {
  if (!animation) return rest(panel)
  flights.set(panel, animation)
  // Switching to reduced motion cancels CSS transitions without an end event.
  const end = () => { if (flights.get(panel) === animation) rest(panel) }
  void animation.finished.then(end, end)
}

/** Only translate the full-height shell while moving. At rest the half sheet ends 8px above the edge. */
function land(panel: HTMLDialogElement, start: number, expanded: boolean) {
  const height = parseFloat(panel.style.getPropertyValue('--vq-view-height'))
  const target = expanded ? 0 : height / 2
  rest(panel)
  if (Math.abs(start - target) < .5 || !panel.getAnimations) return
  panel.style.setProperty('--vq-shift', start + 'px')
  panel.setAttribute('data-grab', '')
  void panel.offsetHeight
  panel.setAttribute('data-landing', '')
  panel.removeAttribute('data-grab')
  panel.style.setProperty('--vq-shift', target + 'px')
  const travel = panel.getAnimations().find(animation => 'transitionProperty' in animation &&
    animation.transitionProperty === 'transform')
  finishFlight(panel, travel)
}

/** 贝塞尔起始切线与松手速度相接。全高端不允许越过屏底，半高端可轻微回弹。 */
function releaseCurve(panel: HTMLDialogElement, drag: Drag, expanded: boolean) {
  const remaining = (expanded ? 0 : drag.yLimit) - drag.distance
  const slope = Math.abs(remaining) < 1 ? 0 : drag.speed * motion.morph.ms / remaining
  const tangent = Math.max(-.2, Math.min(.82, .21 * slope))
  const end = expanded ? 1 : 1.16
  panel.style.setProperty('--vq-sheet-ease', 'cubic-bezier(.21,' + tangent + ',.4,' + end + ')')
}

function grabSheet(handle: HTMLElement, panel: HTMLDialogElement, signal: AbortSignal,
  settle: (expanded: boolean, start: number) => void): () => void {
  let drag: Drag | undefined
  let frame = 0
  const draw = () => {
    frame = 0
    if (drag) panel.style.setProperty('--vq-shift', drag.distance + 'px')
  }
  const cancel = () => {
    if (!drag) return
    const id = drag.id
    drag = undefined
    cancelFrame(frame)
    frame = 0
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id)
    panel.removeAttribute('data-grab')
    panel.style.removeProperty('--vq-shift')
  }
  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || drag) return
    const height = parseFloat(panel.style.getPropertyValue('--vq-view-height'))
    if (!panel.hasAttribute('data-compact') || !(height > 0)) return
    const yLimit = height / 2
    const start = sheetOffset(panel)
    rest(panel)
    panel.style.setProperty('--vq-shift', start + 'px')
    panel.setAttribute('data-grab', '')
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start, time: event.timeStamp,
      previous: event.clientY, speed: 0, distance: start, active: false, yLimit }
    try {
      handle.setPointerCapture(event.pointerId)
    } catch {
      cancel()
    }
  }, { signal })
  handle.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return
    if (!drag.active) {
      const dx = Math.abs(event.clientX - drag.x)
      const dy = Math.abs(event.clientY - drag.y)
      const threshold = event.pointerType === 'touch' ? 6 : 3
      if (Math.max(dx, dy) < threshold) return
      if (dy <= dx * 1.25) {
        if (Math.max(dx, dy) >= threshold * 2) cancel()
        return
      }
      drag.active = true
    }
    sample(drag, event)
    if (!frame) frame = requestFrame(draw)
  }, { signal })
  finishGrab(handle, panel, signal, () => drag, cancel, settle)
  return cancel
}

function finishGrab(handle: HTMLElement, panel: HTMLDialogElement, signal: AbortSignal,
  state: () => Drag | undefined, cancel: () => void, settle: (expanded: boolean, start: number) => void): void {
  handle.addEventListener('pointerup', event => {
    const drag = state()
    if (!drag || drag.id !== event.pointerId) return
    sample(drag, event)
    cancel()
    if (!drag.active) return
    const height = 2 * drag.yLimit
    const expanded = expandSheet(height - drag.distance, height, drag.speed)
    releaseCurve(panel, drag, expanded)
    settle(expanded, drag.distance)
  }, { signal })
  const lost = (event: PointerEvent) => { if (state()?.id === event.pointerId) cancel() }
  handle.addEventListener('pointercancel', lost, { signal })
  handle.addEventListener('lostpointercapture', lost, { signal })
  panel.addEventListener('close', cancel, { signal })
  signal.addEventListener('abort', cancel, { once: true })
  window.addEventListener('blur', cancel, { signal })
  document.addEventListener('visibilitychange', cancel, { signal })
}

export function sheet(root: HTMLElement, signal: AbortSignal): void {
  const panel = root.querySelector('dialog')
  const trigger = root.querySelector<HTMLButtonElement>('[aria-haspopup="dialog"]')
  const handle = panel?.querySelector<HTMLElement>('[data-handle]')
  const toggle = panel?.querySelector<HTMLButtonElement>('[data-expand]')
  if (!panel || !trigger || !handle || !toggle) return
  const phone = matchMedia('(max-width: 700px) and (pointer: coarse)')
  const setFull = (expanded: boolean) => {
    panel.toggleAttribute('data-full', expanded)
    toggle.setAttribute('aria-expanded', String(expanded))
    const label = expanded ? toggle.dataset.less : toggle.dataset.more
    if (label && toggle.hasAttribute('aria-label')) toggle.setAttribute('aria-label', label)
    else if (label) toggle.textContent = label
  }
  const settle = (expanded: boolean, start: number) => {
    setFull(expanded)
    land(panel, start, expanded)
  }
  const cancel = grabSheet(handle, panel, signal, settle)
  const fit = (initial = false) => {
    if (!panel.open) return
    cancel()
    rest(panel)
    if (initial || !phone.matches) setFull(false)
    placePicker(trigger, panel, phone.matches, initial)
    if (!initial || !phone.matches || !panel.getAnimations) return
    panel.setAttribute('data-enter', '')
    const lift = panel.getAnimations().find(anim => 'animationName' in anim && anim.animationName === 'vq-sheet-in')
    finishFlight(panel, lift)
  }
  modal(trigger, panel, signal)
  pickerCommands(panel, signal)
  trigger.addEventListener('click', () => fit(true), { signal })
  toggle.addEventListener('click', () => {
    if (!phone.matches || !panel.open) return
    const start = sheetOffset(panel)
    cancel()
    panel.style.removeProperty('--vq-sheet-ease')
    settle(!panel.hasAttribute('data-full'), start)
  }, { signal })
  const resize = () => fit()
  phone.addEventListener('change', resize, { signal })
  window.addEventListener('resize', resize, { signal })
  window.visualViewport?.addEventListener('resize', resize, { signal })
  window.visualViewport?.addEventListener('scroll', resize, { signal })
  // Rotation can queue a page scroll after resize. Keep the open selector and its focus.
  let frame = 0
  document.addEventListener('scroll', () => {
    if (panel.open && !phone.matches && !frame) frame = requestFrame(() => { frame = 0; fit() })
  }, { signal })
  const stop = () => { cancelFrame(frame); frame = 0; rest(panel) }
  panel.addEventListener('close', () => { if (!panel.open) stop() }, { signal })
  signal.addEventListener('abort', stop, { once: true })
}
