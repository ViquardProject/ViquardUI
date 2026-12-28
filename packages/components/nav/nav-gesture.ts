import { intent } from '../../core/adjust.js'
export interface Lens {
  readonly commit: (slot: number) => void
  readonly press: (slot: number, point: number, event: PointerEvent, pitch: number, left: number) => number
  readonly track: (slot: number, width: number, beyond: number) => void
  readonly release: (tap?: boolean) => void
}

interface Touch {
  id: number
  x: number
  y: number
  start: number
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
  const start = lens.press(slot, point, event, pitch, left)
  return { id: event.pointerId, x: event.clientX, y: event.clientY, width: pitch, start,
    offset: event.pointerType==='touch' && start!==slot ? 0 : point - start, owner, moved: false }
}

function capture(touch: Touch, event: PointerEvent): boolean {
  const direction=intent(event.clientX-touch.x,event.clientY-touch.y,event.pointerType==='touch')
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

function track(input: Touch, x: number, count: number, lens?: Lens) {
  const delta = (x - input.x) / input.width
  // Carry the initial grab offset into motion, blending it out over one slot.
  // On release only the fixed hit cells decide, independently of lens inertia.
  const point = input.start + delta + input.offset * (lens ? Math.min(1, Math.abs(delta)) : 1)
  const slot = Math.max(0, Math.min(count - 1, point))
  if (lens) {
    const width = Math.abs(input.width)
    lens.track(slot, width, (point - slot) * width)
  }
  return Math.round(slot)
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
    track(touch, event.clientX, items.length, lens)
  }
  function up(event: PointerEvent) {
    if (!touch || event.pointerId !== touch.id) return
    if (!enabled(bar, touch.owner)) return cancel()
    if (!touch.moved) { end(); blockClick = false; lens.release(true); return }
    const item = items[track(touch, event.clientX, items.length)]!
    if (!enabled(bar, item)) return cancel()
    // Hand focus over without triggering our blur listener. A synchronous
    // commit ends the gesture. Only an ignored click needs the rollback.
    gesture.abort()
    item.focus({ preventScroll: true })
    item.click()
    cancel()
  }
  signal.addEventListener('abort', cancel, { once: true })
  return (slot: number) => { end(); lens.commit(slot) }
}
