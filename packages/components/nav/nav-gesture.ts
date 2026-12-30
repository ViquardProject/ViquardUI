import { intent } from '../../core/adjust.js'
export interface Lens {
  readonly commit: (slot: number) => void
  readonly press: (slot: number, point: number, event: PointerEvent, pitch: number, left: number) => number
  readonly sample?: (event: PointerEvent) => void
  readonly track: (slot: number, width: number, beyond: number) => void
  readonly release: (tap?: boolean) => void
}

interface Touch {
  id: number
  x: number
  y: number
  start: number
  origin: number
  offset: number
  width: number
  moved: boolean
  owner: HTMLElement
}

export const unavailable = ':disabled,[hidden],[aria-disabled=true]'

function enabled(bar: HTMLElement, item: HTMLElement) {
  return item.isConnected && !item.matches(unavailable) && !bar.matches('[data-compact],[data-collapsed]')
}

function begin(bar: HTMLElement, items: HTMLElement[], lens: Lens, event: PointerEvent): Touch | undefined {
  if (!event.isPrimary || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
  // The pointerdown listener is on the rail, so its target is a DOM node.
  const slot = items.findIndex(item => item.contains(event.target as Node))
  const owner = items[slot]
  if (!owner || !enabled(bar, owner)) return
  const { left, width } = owner.getBoundingClientRect()
  if (!width) return
  const pitch = getComputedStyle(bar).direction === 'rtl' ? -width : width
  const point = slot + (event.clientX - left - width / 2) / pitch
  lens.sample?.(event)
  const start = lens.press(slot, point, event, pitch, left)
  return { id: event.pointerId, x: event.clientX, y: event.clientY, width: pitch, start, origin: point,
    offset: event.pointerType==='touch' && start!==slot ? 0 : point - start, owner, moved: false }
}

function directionOf(touch: Touch, event: PointerEvent) {
  return intent(event.clientX-touch.x,event.clientY-touch.y,event.pointerType==='touch')
}

function capture(touch: Touch, event: PointerEvent): boolean {
  const direction=directionOf(touch, event)
  if(direction!=='drag')return direction==='wait'
  try {
    touch.owner.setPointerCapture(event.pointerId)
    touch.moved = true
    return true
  } catch {
    return false
  }
}

function listen(input: Touch, options: { signal: AbortSignal }, cancel: () => void) {
  const { owner, id } = input
  const lost = (e: PointerEvent) => { if (id === e.pointerId) cancel() }
  window.addEventListener('pointercancel', lost, options)
  // A nested label can lose implicit touch capture to its own button.
  // That event bubbles through the new owner while the drag continues.
  owner.addEventListener('lostpointercapture', e => { if (e.target === owner) lost(e) }, options)
  owner.addEventListener('blur', () => { if (input.moved) cancel() }, options)
  for (const event of ['blur','resize','pagehide']) window.addEventListener(event,cancel,options)
  document.addEventListener('visibilitychange', cancel, options)
  document.addEventListener('focusin', e => {
    // WebKit can focus the nearest focusable container on mousedown.
    // Once the drag is locked, moving focus must still cancel it.
    if (e.target !== owner && (input.moved || !(e.target instanceof Node && e.target.contains(owner)))) cancel()
  }, options)
  document.addEventListener('keydown', cancel, { signal: options.signal, capture:true })
}

function track(input: Touch, event: PointerEvent, count: number, lens: Lens, release = false) {
  lens.sample?.(event)
  const delta = (event.clientX - input.x) / input.width
  // Carry the initial grab offset into motion, blending it out over one slot.
  // On release only the fixed hit cells decide, independently of lens inertia.
  const point = release ? input.origin + delta : input.start + delta + input.offset * Math.min(1, Math.abs(delta))
  const slot = Math.max(0, Math.min(count - 1, point))
  if (!release) {
    const width = Math.abs(input.width)
    lens.track(slot, width, (point - slot) * width)
  }
  return Math.round(slot)
}

// Hand focus over without triggering the blur listener. A synchronous
// commit ends the gesture. Only an ignored click needs the rollback.
function activate(bar: HTMLElement, item: HTMLElement, gesture: AbortController) {
  if (!enabled(bar, item)) return
  gesture.abort()
  // A touch drag skips mousedown. Keep roving focus on the landing
  // slot without inheriting a keyboard ring from the previous focus.
  item.focus({ preventScroll: true, focusVisible: false })
  item.click()
}

/** 仅锁定后接管指针。普通点击和修饰键点击继续走浏览器原生路径。 */
export function drag(bar: HTMLElement, items: HTMLElement[], lens: Lens, signal: AbortSignal) {
  let touch: Touch | undefined
  let gesture: AbortController
  let blockClick = false
  const end = () => {
    if (!touch) return
    const { id, owner } = touch
    touch = undefined
    gesture.abort()
    blockClick = true
    bar.removeAttribute('data-vq-track')
    bar.removeAttribute('data-vq-touch')
    if (owner.hasPointerCapture(id)) owner.releasePointerCapture(id)
  }
  const cancel = () => { if (touch) { end(); lens.release() } }
  bar.addEventListener('pointerdown', event => {
    if (touch) return
    blockClick = false
    touch = begin(bar, items, lens, event)
    if (!touch) return
    bar.setAttribute('data-vq-touch', '')
    gesture = new AbortController()
    const options = { signal: gesture.signal, passive: true }
    window.addEventListener('pointermove', move, options)
    window.addEventListener('pointerup', up, options)
    listen(touch, options, cancel)
  }, { signal })
  bar.addEventListener('dragstart', event => { if (touch) event.preventDefault() }, { signal })
  bar.addEventListener('click', event => {
    if (!blockClick || !event.detail) return
    blockClick = false
    event.preventDefault()
    event.stopImmediatePropagation()
  }, { signal, capture: true })
  function move(event: PointerEvent) {
    if (!touch || event.pointerId !== touch.id) return
    if (!touch.moved) {
      if (!capture(touch, event)) return cancel()
      if (!touch.moved) return
      bar.setAttribute('data-vq-track', '')
    }
    track(touch, event, items.length, lens)
  }
  function up(event: PointerEvent) {
    if (!touch || event.pointerId !== touch.id) return
    if (!enabled(bar, touch.owner)) return cancel()
    // A quick swipe can finish before the browser delivers its first
    // coalesced move. Respect the final hit without claiming a vertical pan.
    if (!touch.moved) {
      const direction = directionOf(touch, event)
      if (direction==='cancel') return cancel()
      if (direction==='wait') { end(); blockClick = false; lens.release(true); return }
    }
    activate(bar, items[track(touch, event, items.length, lens, true)]!, gesture)
    cancel()
  }
  signal.addEventListener('abort', cancel, { once: true })
  return (slot: number) => { end(); lens.commit(slot) }
}
