import { requestFrame, cancelFrame } from './scheduler.js'
import { visibleBox } from './transitions.js'

/** An anchor may still have a viewport rect when clipped by a scrolling parent. */
export function visibleAnchor(node: Element, box: DOMRect) {
  if (!node.isConnected || !visibleBox(box) || getComputedStyle(node).visibility !== 'visible') return false
  let left = 0, top = 0, right = innerWidth, bottom = innerHeight
  for (let parent: Element | null = node; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent)
    if (parent !== node && (style.overflowX !== 'visible' || style.overflowY !== 'visible')) {
      const rect = parent.getBoundingClientRect()
      if (style.overflowX !== 'visible') { left = Math.max(left, rect.left); right = Math.min(right, rect.right) }
      if (style.overflowY !== 'visible') { top = Math.max(top, rect.top); bottom = Math.min(bottom, rect.bottom) }
    }
    if (style.position === 'fixed') break
  }
  return visibleBox(box, { left, top, width:right-left, height:bottom-top })
}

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
  signal.addEventListener('abort', () => cancelFrame(frame), { once: true })
}

