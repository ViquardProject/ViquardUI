import { requestFrame, cancelFrame } from './scheduler.js'
export interface Translation {
  startX: number
  startY: number
  dx: number
  dy: number
}

export function bindTranslation(
  el: HTMLElement, read: () => {x: number, y: number},
  write: (x: number, y: number) => void, signal: AbortSignal,
  ended?: (cancelled: boolean) => void
) {
  let contact: (Translation & { id: number }) | undefined
  let pending = 0
  function sample(e: PointerEvent) {
    if (contact?.id !== e.pointerId) return
    contact.dx = e.clientX - contact.startX
    contact.dy = e.clientY - contact.startY
  }
  let origin: {x:number,y:number}
  function paint() {
    pending = 0
    if (contact) write(origin.x + contact.dx, origin.y + contact.dy)
  }
  function finish(cancel: boolean) {
    if (!contact) return
    cancelFrame(pending)
    pending = 0
    const { id } = contact
    if (cancel) write(origin.x, origin.y)
    else paint()
    contact = undefined
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id)
    ended?.(cancel)
  }
  el.addEventListener('pointerdown', e => {
    if (contact || !e.isPrimary || e.button !== 0) return
    try { el.setPointerCapture(e.pointerId) } catch { return }
    origin = read()
    contact = { id: e.pointerId, startX: e.clientX, startY: e.clientY, dx: 0, dy: 0 }
  }, { signal })
  el.addEventListener('pointermove', e => {
    if (contact?.id !== e.pointerId) return
    sample(e)
    if (!pending) pending = requestFrame(paint)
  }, { signal })
  el.addEventListener('pointerup', e => {
    if (contact?.id === e.pointerId) { sample(e); finish(false) }
  }, { signal })
  for (const event of ['pointercancel', 'lostpointercapture'] as const) {
    el.addEventListener(event, e => {
      if (contact?.id === e.pointerId && (event !== 'lostpointercapture' || e.target === el)) finish(true)
    }, { signal })
  }
  // WebKit does not necessarily move keyboard focus to the pressed button.
  window.addEventListener('keydown', e => {
    if (contact && e.key === 'Escape') {
      e.preventDefault()
      finish(true)
    }
  }, { signal, capture: true })
  window.addEventListener('blur', () => finish(true), { signal })
  window.addEventListener('pagehide', () => finish(true), { signal })
  document.addEventListener('visibilitychange', () => { if (document.hidden) finish(true) }, { signal })
  signal.addEventListener('abort', () => finish(true), { once: true })
  return () => finish(true)
}

// A two-dimensional handle still owns a native click. Capture only after
// intent is clear. A fast release may carry the only displaced sample.
interface Pull {
  sample?(): void
  move?(dx: number, dy: number): void
  end(cancelled: boolean, moved: boolean): void
}
type Begin = (event: PointerEvent) => Pull | undefined

export function pullSession(el: HTMLElement, start: PointerEvent, pull: Pull, finish: (suppress: boolean) => void) {
  const scope = new AbortController()
  const { signal } = scope, id = start.pointerId
  let moved = false, frame = 0, dx = 0, dy = 0
  function draw() {
    frame = 0
    if (pull.move) pull.move(dx,dy)
  }
  function end(cancelled = true) {
    if (signal.aborted) return
    scope.abort()
    cancelFrame(frame)
    finish(cancelled || moved)
    if (el.hasPointerCapture(id)) el.releasePointerCapture(id)
    pull.end(cancelled,moved)
  }
  function update(event: PointerEvent) {
    const up = event.type === 'pointerup'
    if (event.pointerId !== id || (!up && !event.buttons)) return
    if (!el.isConnected || el.matches(':disabled,[aria-disabled=true]')) return end()
    dx = event.clientX - start.clientX
    dy = event.clientY - start.clientY
    // A compositor-adjusted touchend may differ from the original tap by
    // a few pixels without any move. Preserve the normal drag threshold.
    const slop = start.pointerType === 'touch' ? (up ? 8 : 6) : 3
    if (!moved && dx*dx + dy*dy > slop*slop) {
      if (!up) {
        try { el.setPointerCapture(id) } catch { return end() }
      }
      moved = true
    }
    if (moved && pull.sample) pull.sample()
    if (up) {
      cancelFrame(frame)
      if (moved) draw()
      end(false)
    } else if (moved && pull.move && !frame) frame = requestFrame(draw)
  }
  const lost = (event: PointerEvent) => { if (event.pointerId === id) end() }
  const cancel = () => end()
  const options = { signal, capture: true, passive: true }
  window.addEventListener('pointermove',update,options)
  window.addEventListener('pointerup',update,options)
  window.addEventListener('pointercancel',lost,options)
  // Touch starts with implicit capture on the icon under the finger. Its
  // loss bubbles when explicit capture transfers to the parent button.
  el.addEventListener('lostpointercapture',event => { if (event.target === el) lost(event) },{signal})
  for (const key of ['blur','resize','pagehide']) window.addEventListener(key,cancel,{signal})
  // Focus can settle at a fractional scroll offset between down and up.
  // Measure from the start so small deltas still cancel once they add up.
  const x = scrollX, y = scrollY
  document.addEventListener('scroll',event => {
    if (event.target instanceof Element ? event.target.contains(el) : Math.hypot(x-scrollX,y-scrollY) >= .5) cancel()
  },options)
  document.addEventListener('visibilitychange',cancel,{signal})
  document.addEventListener('keydown',e => {
    if (['Escape','Tab','Enter',' '].includes(e.key)) cancel()
  },options)
  return cancel
}

export function bindPull(el: HTMLElement, begin: Begin, signal: AbortSignal) {
  let stop: (()=>void) | undefined
  let suppress = false
  const cancel = () => stop?.()
  el.addEventListener('pointerdown',event => {
    if (stop || !event.isPrimary || event.button !== 0 || event.ctrlKey || event.metaKey || event.altKey) return
    suppress = false
    if (el.matches(':disabled,[aria-disabled=true]')) return
    const pull = begin(event)
    if (pull) stop = pullSession(el,event,pull,block => { suppress = block; stop = undefined })
  },{signal})
  el.addEventListener('dragstart',e => { if (stop) e.preventDefault() },{signal})
  el.addEventListener('click',e => {
    if (!suppress || (!e.detail && !(e instanceof PointerEvent && e.pointerType))) return
    suppress = false
    e.preventDefault()
    e.stopImmediatePropagation()
  },{capture:true,signal})
  signal.addEventListener('abort',cancel,{once:true})
  return cancel
}
