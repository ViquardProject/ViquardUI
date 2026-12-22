import { calendar as msFor } from '../../tokens/timing.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { motionAllowed as calendarMotion, watchMotion } from '../../dom/preferences.js'
import { intent } from '../../core/adjust.js'
import { listen } from './data-events.js'
export { watchMotion, calendarMotion }

export function monthMotion(grid: HTMLElement, signal: AbortSignal) {
  let active: Animation | undefined
  const stop = () => active?.cancel()
  signal.addEventListener('abort', stop, { once: true })
  return (direction: number) => {
    const previous = active && active.playState !== 'finished' && active.playState !== 'idle'
    const style = getComputedStyle(grid)
    const first = previous ? { opacity: Number(style.opacity), transform: style.transform } :
      { opacity: .52, transform: direction ? 'translateX(' + direction * 18 + '%)' : 'scale(.955)' }
    stop()
    if (!calendarMotion() || !grid.animate) return
    active = grid.animate([first,
      { opacity: 1, transform: 'none' },
    ], { duration: msFor.month, easing: 'cubic-bezier(.18,.77,.25,1)' })
    watchMotion(active)
  }
}

function day(target: EventTarget | null) {
  return target instanceof Element ? target.closest<HTMLButtonElement>('button[data-date]:enabled') : null
}

function follow(grid: HTMLElement, down: PointerEvent) {
  const touch = down.pointerType === 'touch'
  const animate = touch && calendarMotion()
  const scope = new AbortController()
  let locked = false
  let frame: number | undefined
  let latest = down
  let aim = day(down.target)
  aim?.setAttribute('data-aim', '')
  function show() {
    frame = undefined
    if (touch) {
      if (animate) {
        const offset = Math.max(-40, Math.min(40, (latest.clientX - down.clientX) * .28))
        grid.style.setProperty('--vq-cal-drag', offset + 'px')
      }
    } else {
      const target = day(document.elementFromPoint(latest.clientX, latest.clientY))
      aim?.removeAttribute('data-aim')
      aim = target && grid.contains(target) ? target : null
      aim?.setAttribute('data-aim', '')
    }
  }
  function move(event: PointerEvent) {
    latest = event
    if (!locked) {
      const dx = latest.clientX - down.clientX, dy = latest.clientY - down.clientY
      const decision = touch ? intent(dx, dy, true) : Math.hypot(dx, dy) > 4 ? 'drag' : 'wait'
      if (decision !== 'drag') return decision
      locked = true
      if (touch) {
        aim?.removeAttribute('data-aim')
        grid.toggleAttribute('data-dragging', true)
        if (animate) for (const item of grid.getAnimations?.() ?? []) item.cancel()
      }
      if (event.type === 'pointermove' && grid.setPointerCapture) {
        try { grid.setPointerCapture(down.pointerId) } catch { return 'cancel' }
      }
    }
    if (event.type === 'pointermove' && frame === undefined) frame = requestFrame(show)
    return 'drag'
  }
  function end() {
    scope.abort()
    if (frame !== undefined) cancelFrame(frame)
    aim?.removeAttribute('data-aim')
    grid.removeAttribute('data-dragging')
    grid.style.removeProperty('--vq-cal-drag')
    if (grid.hasPointerCapture?.(down.pointerId)) grid.releasePointerCapture(down.pointerId)
  }
  return { move, end, signal: scope.signal }
}

export function trackCalendar(
  grid: HTMLElement, signal: AbortSignal, pick: (value: string) => void, turn: (step: number) => void,
) {
  let stop: (() => void) | undefined
  let suppress = false
  listen(signal, grid, 'pointerdown', down => {
    if (!down.isPrimary || down.button || stop) return
    suppress = false
    const drag = follow(grid, down)
    const cancel = () => {
      suppress = true
      drag.end()
      stop = undefined
    }
    stop = cancel
    function sample(event: PointerEvent) {
      if (event.pointerId !== down.pointerId) return
      const state = drag.move(event)
      if (state === 'cancel') return cancel()
      if (event.type !== 'pointerup') return
      drag.end()
      stop = undefined
      if (state !== 'drag') return
      suppress = true
      if (down.pointerType === 'touch') {
        const dx = down.clientX - event.clientX
        if (Math.abs(dx) > 38) turn(Math.sign(dx))
      } else {
        const target = day(document.elementFromPoint(event.clientX, event.clientY))
        if (target?.dataset.date && grid.contains(target)) pick(target.dataset.date)
      }
    }
    listen(drag.signal, document, 'pointermove', sample)
    listen(drag.signal, document, 'pointerup', sample)
    listen(drag.signal, document, 'pointercancel', event => { if (event.pointerId === down.pointerId) cancel() })
    listen(drag.signal, grid, 'lostpointercapture', event => { if (event.target === grid) cancel() })
    listen(drag.signal, window, 'blur', cancel)
  })
  listen(signal, grid, 'click', event => {
    if (suppress && event.detail) return
    const key = day(event.target)?.dataset.date
    if (key) pick(key)
  })
  signal.addEventListener('abort', () => stop?.(), { once: true })
}
