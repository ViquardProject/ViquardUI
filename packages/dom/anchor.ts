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

function scrollOwner(trigger: HTMLElement, signal: AbortSignal, change: (event: Event) => void) {
  window.addEventListener('scroll', event => {
    if (!(event.target instanceof Element) || event.target.contains(trigger)) change(event)
  }, { signal, capture: true, passive: true })
}

/** Dismiss a menu on scroll. Firefox can settle by one CSS pixel after keyboard focus. */
export function closeOnScroll(trigger: HTMLElement, signal: AbortSignal, _place: () => void, close: () => void) {
  const x = scrollX, y = scrollY
  scrollOwner(trigger,signal,event=>{
    if (event.target instanceof Element || Math.abs(x-scrollX)>1 || Math.abs(y-scrollY)>1) close()
  })
}

/** Follow a callout until its anchor leaves the viewport. */
export function followAnchor(trigger: HTMLElement, signal: AbortSignal, place: () => void, close: () => void, menu = false) {
  if (menu) return closeOnScroll(trigger,signal,place,close)
  let frame = 0
  scrollOwner(trigger,signal,()=>{
    if (!frame) frame = requestFrame(() => {
      frame = 0
      const box = trigger.getBoundingClientRect()
      if (box.bottom <= 0 || box.top >= innerHeight || !box.width) close()
      else place()
    })
  })
  signal.addEventListener('abort', () => cancelFrame(frame), { once: true })
}
