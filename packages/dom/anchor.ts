import { requestFrame, cancelFrame } from './scheduler.js'

/** A callout follows its anchor until the trigger leaves the viewport. Dismiss a command menu on scroll. */
export function followAnchor(trigger: HTMLElement, signal: AbortSignal, place: () => void, close: () => void, menu: boolean) {
  const origin = { x: scrollX, y: scrollY }
  let frame = 0
  document.addEventListener('scroll', event => {
    if (event.target instanceof Element && !event.target.contains(trigger)) return
    // Firefox can settle by one CSS pixel after bringing a keyboard trigger into view.
    // Compare with the opening position so incremental scrolling still dismisses the menu.
    if (event.target === document && menu && Math.abs(origin.x - scrollX) <= 1 && Math.abs(origin.y - scrollY) <= 1) return
    if (menu) return close()
    if (!frame) frame = requestFrame(() => {
      frame = 0
      const box = trigger.getBoundingClientRect()
      if (box.bottom <= 0 || box.top >= innerHeight || !box.width) close()
      else place()
    })
  }, { signal, capture: true, passive: true })
  signal.addEventListener('abort', () => cancelFrame(frame), { once: true })
}

