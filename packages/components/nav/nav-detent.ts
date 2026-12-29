import { stopSurface } from '../../dom/presence.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { spring } from '../../core/adjust-motion.js'
import { expandSheet } from '../../core/nav.js'
import { motion } from '../../tokens/index.js'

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
  painted: number
  move: (distance: number) => void
  active: boolean
}

/** CSS px，使用松开时的最后坐标。停顿超过 80 ms 或倒退的时戳不能贡献速度。 */
function sample(drag: Drag, event: PointerEvent): void {
  const dt = event.timeStamp - drag.time
  if (dt > 80 || dt < 0) drag.speed = 0
  else if (dt > 0 && event.clientY !== drag.previous) drag.speed = (event.clientY - drag.previous) / dt
  if (event.clientY !== drag.previous) drag.time = event.timeStamp
  drag.previous = event.clientY
  drag.distance = Math.max(Math.min(0,drag.start),
    Math.min(drag.start + event.clientY - drag.y, Math.max(drag.start, drag.yLimit)))
}

/** 捕获当前可见的平移量，避免在展开或回收途中按住把手时跳到目标锚点。 */
export function sheetOffset(panel: HTMLDialogElement) {
  const offset = panel.getBoundingClientRect().top - (window.visualViewport?.offsetTop ?? 0) - 12
  return panel.matches('.vq-edit-sheet:is([data-grab],[data-landing])') ? offset : Math.max(0,offset)
}

const flights = new WeakMap<HTMLDialogElement, Animation>()

// The floating editor has an 8px inset on three sides. Clip the travelling
// sheet at the same fraction of that inset, keeping all text at 1x. The
// extra 12px of backing in nav-handoff.css covers a full-height rebound.
function position(panel: HTMLDialogElement, limit: number) {
  const edit = panel.classList.contains('vq-edit-sheet')
  return (distance: number) => {
    panel.style.transform = 'translateY(' + distance + 'px)'
    if (!edit) return
    const edge = Math.max(0,Math.min(8,8 * distance / limit))
    const bottom = 12 + edge + Math.min(limit + 8,distance)
    const radius = 56 - edge
    panel.style.clipPath = `inset(0 ${edge}px ${bottom}px round 38px 38px ${radius}px ${radius}px)`
  }
}

export function rest(panel: HTMLDialogElement) {
  flights.delete(panel)
  if (panel.hasAttribute('data-enter') && !panel.hasAttribute('data-leaving')) stopSurface(panel)
  panel.removeAttribute('data-enter')
  if (!panel.matches('[data-grab],[data-landing]')) return
  panel.removeAttribute('data-grab')
  panel.removeAttribute('data-landing')
  panel.style.removeProperty('transform')
  if (panel.classList.contains('vq-edit-sheet')) {
    panel.style.removeProperty('clip-path')
    panel.style.removeProperty('--vq-sheet-time')
    panel.style.removeProperty('--vq-sheet-ease')
  }
}

export function finishFlight(panel: HTMLDialogElement, animation: Animation | undefined) {
  if (!animation) return rest(panel)
  flights.set(panel, animation)
  // Switching to reduced motion cancels CSS transitions without an end event.
  const end = () => { if (flights.get(panel) === animation) rest(panel) }
  void animation.finished.then(end, end)
}

/** Interpolate both edges on one clock, without changing layout on each frame. */
export function land(panel: HTMLDialogElement, start: number, expanded: boolean, speed = 0) {
  const height = parseFloat(panel.style.getPropertyValue('--vq-view-height'))
  const target = expanded ? 0 : height / 2
  rest(panel)
  if (!(height > 0) || Math.abs(start - target) < .5 || !panel.getAnimations) return
  if (panel.classList.contains('vq-edit-sheet')) editorCurve(panel,target-start,height/2,speed)
  const move = position(panel,height/2)
  move(start)
  panel.setAttribute('data-grab', '')
  void panel.offsetHeight
  panel.setAttribute('data-landing', '')
  panel.removeAttribute('data-grab')
  move(target)
  const travel = panel.getAnimations().find(animation => 'transitionProperty' in animation &&
    animation.transitionProperty === 'transform')
  finishFlight(panel, travel)
}

// The measured long trip peaks about 1.2% past its detent. The short pull
// settles on a similar time scale without crossing it. Sample once on
// release so the clip and translation can run without a JS tick loop.
function editorCurve(panel: HTMLDialogElement, remaining: number, limit: number, speed: number) {
  const travel = Math.min(1,Math.abs(remaining)/limit)
  const duration = 490
  const velocity = Math.max(-2, Math.min(8, 1000 * speed / remaining))
  const bounce = Math.max(0,Math.min(1,(travel-.2)*2,640/Math.abs(remaining)))
  const damping = 1 - bounce * .185
  const points = Array.from({length:33},(_,i) => {
    if (i === 0 || i === 32) return i/32
    const {x} = spring(0,velocity,1,duration*i/32,19.5,damping)
    return Math.min(1 + .013*bounce, x).toFixed(5)
  })
  const fallback = `cubic-bezier(.21,${.21*velocity*duration/1000},.4,${1+.08*bounce})`
  const curve = CSS.supports('transition-timing-function','linear(0, 1)') ? 'linear('+points.join(',')+')' : fallback
  panel.style.setProperty('--vq-sheet-time',duration+'ms')
  panel.style.setProperty('--vq-sheet-ease',curve)
}

/** The compact selector retains its projected velocity and half-height return curve. */
function releaseCurve(panel: HTMLDialogElement, drag: Drag, expanded: boolean) {
  const remaining = (expanded ? 0 : drag.yLimit) - drag.distance
  const slope = Math.abs(remaining) < 1 ? 0 : drag.speed * motion.morph.ms / remaining
  const tangent = Math.max(-.2, Math.min(.82, .21 * slope))
  const end = expanded ? 1 : 1.16
  panel.style.setProperty('--vq-sheet-ease', 'cubic-bezier(.21,' + tangent + ',.4,' + end + ')')
}

function begin(panel: HTMLDialogElement, event: PointerEvent): Drag | undefined {
  const height = parseFloat(panel.style.getPropertyValue('--vq-view-height'))
  if (!panel.hasAttribute('data-compact') || !(height > 0)) return
  const yLimit = height / 2
  const start = sheetOffset(panel)
  const move = position(panel,yLimit)
  rest(panel)
  move(start)
  panel.setAttribute('data-grab', '')
  return { id: event.pointerId, x: event.clientX, y: event.clientY, start, time: event.timeStamp,
    previous: event.clientY, speed: 0, distance: start, painted: start, move, active: false, yLimit }
}

export function grabSheet(handle: HTMLElement, panel: HTMLDialogElement, signal: AbortSignal,
  settle: (expanded: boolean, start: number, speed: number) => void): () => void {
  let drag: Drag | undefined
  let frame = 0
  const draw = () => {
    frame = 0
    if (!drag || drag.painted === drag.distance) return
    drag.painted = drag.distance
    drag.move(drag.painted)
  }
  const cancel = () => {
    if (!drag) return
    const id = drag.id
    drag = undefined
    cancelFrame(frame)
    frame = 0
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id)
    rest(panel)
  }
  const reverse = () => {
    if (!drag) return
    const start = drag.painted
    cancel()
    panel.style.removeProperty('--vq-sheet-ease')
    land(panel, start, panel.hasAttribute('data-full'))
  }
  handle.addEventListener('dragstart', event => event.preventDefault(), { signal })
  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || drag || panel.hasAttribute('data-leaving')) return
    drag = begin(panel,event)
    if (!drag) return
    try {
      handle.setPointerCapture(event.pointerId)
      // The grip is not a button. A compatibility mousedown may otherwise
      // move focus out of the editor or start a second, native drag.
      if (event.cancelable) event.preventDefault()
    } catch {
      reverse()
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
        if (Math.max(dx, dy) >= threshold * 2) reverse()
        return
      }
      drag.active = true
    }
    sample(drag, event)
    if (!frame) frame = requestFrame(draw)
  }, { signal })
  finishGrab(handle, panel, signal, () => drag, cancel, reverse, settle)
  return cancel
}

function finishGrab(handle: HTMLElement, panel: HTMLDialogElement, signal: AbortSignal,
  state: () => Drag | undefined, cancel: () => void, reverse: () => void,
  settle: (expanded: boolean, start: number, speed: number) => void): void {
  handle.addEventListener('pointerup', event => {
    const drag = state()
    if (!drag || drag.id !== event.pointerId) return
    if (!drag.active) return reverse()
    sample(drag, event)
    cancel()
    const height = 2 * drag.yLimit
    const expanded = expandSheet(height - drag.distance, height, drag.speed)
    // A last pointer sample can arrive before the scheduled frame is drawn.
    // Choose the detent with that sample, but leave from the displayed pose.
    const editing = panel.classList.contains('vq-edit-sheet')
    if (!editing) releaseCurve(panel, drag, expanded)
    settle(expanded, editing ? drag.painted : drag.distance, drag.speed)
  }, { signal })
  const lost = (event: PointerEvent) => { if (state()?.id === event.pointerId) reverse() }
  handle.addEventListener('pointercancel', lost, { signal })
  handle.addEventListener('lostpointercapture', lost, { signal })
  panel.addEventListener('close', cancel, { signal })
  signal.addEventListener('abort', cancel, { once: true })
  window.addEventListener('blur', reverse, { signal })
  document.addEventListener('visibilitychange', cancel, { signal })
}
