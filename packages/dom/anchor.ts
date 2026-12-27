import { requestFrame, cancelFrame } from './scheduler.js'

/** A callout follows its anchor until the trigger leaves the viewport. Dismiss a command menu on scroll. */
export function followAnchor(trigger: HTMLElement, signal: AbortSignal, place: () => void, close: () => void, menu: boolean) {
  const x = scrollX, y = scrollY
  let frame = 0
  window.addEventListener('scroll', event => {
    if (event.target instanceof Element) {
      if (!event.target.contains(trigger)) return
    }
    // Firefox can settle by one CSS pixel after bringing a keyboard trigger into view.
    // Compare with the opening position so incremental scrolling still dismisses the menu.
    else if (menu && Math.abs(x - scrollX) <= 1 && Math.abs(y - scrollY) <= 1) return
    if (menu) return close()
    if (!frame) frame = requestFrame(() => {
      frame = 0
      const box = trigger.getBoundingClientRect()
      if (box.bottom <= 0 || box.top >= innerHeight || !box.width) close()
      else place()
    })
  }, { signal, capture: true, passive: true })
  // A trigger can disappear without scrolling, e.g. a row removed by a
  // filter. Observe only the live trigger and release it with the layer.
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    if (!trigger.isConnected || !trigger.getClientRects().length) close()
  })
  observer?.observe(trigger)
  signal.addEventListener('abort', () => {
    observer?.disconnect()
    cancelFrame(frame)
  }, { once: true })
}

