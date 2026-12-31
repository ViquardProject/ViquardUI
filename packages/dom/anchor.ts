import { requestFrame, cancelFrame } from './scheduler.js'
import { visibleBox } from './transitions.js'

// Overflow clips at the scrollport. Exclude borders and scrollbars, and
// convert layout pixels to viewport pixels for scaled containers.
function scrollport(node: Element) {
  const rect = node.getBoundingClientRect()
  if (!(node instanceof HTMLElement) || node === document.documentElement) return rect
  const x = node.offsetWidth ? rect.width / node.offsetWidth : 1
  const y = node.offsetHeight ? rect.height / node.offsetHeight : 1
  const left = rect.left + node.clientLeft * x, top = rect.top + node.clientTop * y
  return { left, top, right: left + node.clientWidth * x, bottom: top + node.clientHeight * y }
}

/** An anchor may still have a viewport rect when clipped by a scrolling parent. */
export function visibleAnchor(node: Element, box: DOMRect, partial = false) {
  if (!node.isConnected || (!partial && !visibleBox(box)) || getComputedStyle(node).visibility !== 'visible') return false
  const view = window.visualViewport
  let left = view?.offsetLeft ?? 0, top = view?.offsetTop ?? 0
  let right = left + (view?.width ?? innerWidth), bottom = top + (view?.height ?? innerHeight)
  for (let parent: Element | null = node; parent; parent = parent.parentElement) {
    const style = getComputedStyle(parent)
    if (parent !== node && (style.overflowX !== 'visible' || style.overflowY !== 'visible')) {
      const rect = scrollport(parent)
      if (style.overflowX !== 'visible') { left = Math.max(left, rect.left); right = Math.min(right, rect.right) }
      if (style.overflowY !== 'visible') { top = Math.max(top, rect.top); bottom = Math.min(bottom, rect.bottom) }
    }
    if (style.position === 'fixed') break
  }
  // A callout stays attached to any visible part of the anchor. Motion
  // between two anchors still needs enough of both to be recognizable.
  if (partial) return Math.max(left, box.left) < Math.min(right, box.right) &&
    Math.max(top, box.top) < Math.min(bottom, box.bottom)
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
      if (!visibleAnchor(trigger, box, true)) close()
      else place()
    })
  })
  signal.addEventListener('abort', () => cancelFrame(frame), { once: true })
}
