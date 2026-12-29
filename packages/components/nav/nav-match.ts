import { visibleAnchor } from '../../dom/anchor.js'
import { motionPlan, visibleBox } from '../../dom/transitions.js'
import { motionAllowed, watchMotion } from '../../dom/preferences.js'
import { adaptive, revealCurve, seatCurve } from '../../tokens/timing.js'

// Measure the ink's position rather than the entire row. No duplicated title,
// announcement or focus target, even during repeated back/forward navigation.
function textFrame(el?: Element | null) {
  if (!el?.isConnected) return
  const text = Array.from(el.childNodes).find(n => n instanceof Text && n.data.trim())
  const range = document.createRange()
  range.selectNodeContents(text || el)
  const rect = range.getBoundingClientRect()
  return rect.width && rect.height ? rect : undefined
}

function delta(a: DOMRect, b: DOMRect) {
  const dx = a.left - b.left + (a.width - b.width) / 2
  const dy = a.top - b.top + (a.height - b.height) / 2
  return { distance: Math.hypot(dx, dy), translate: dx + 'px ' + dy + 'px' }
}

export function titleTransfer(signal: AbortSignal) {
  let running: Animation | undefined, previous: HTMLElement | undefined
  signal.addEventListener('abort', () => running?.cancel(), { once: true })
  return (from: Element | undefined | null, to: HTMLElement, change: () => void) => {
    const enabled = typeof to.animate === 'function' && !signal.aborted && motionAllowed()
    const label = from?.textContent?.trim()
    const previousLabel = to.textContent
    const continuing = running?.playState === 'running' || running?.playState === 'paused'
    const live = continuing && previous?.isConnected && previous.textContent?.trim() === label
    const first = enabled && textFrame(live ? previous : from)
    const opacity = live ? Number(getComputedStyle(previous!).opacity) : .24
    running?.cancel()
    previous = to
    change()
    if (!enabled || signal.aborted) return
    // A new destination has no geometric relationship to an outgoing
    // title. Keep its baseline still unless a matching label was selected.
    if (!first || !label || label !== to.textContent?.trim()) {
      if (previousLabel === to.textContent) return
      running = to.animate([{ opacity: .76 }, { opacity: 1 }], { duration: adaptive.fade, easing: revealCurve })
      watchMotion(running)
      return
    }
    const last = textFrame(to)
    if (!last) return
    const { distance, translate } = delta(first, last)
    if (distance < 1 || distance > Math.min(innerHeight * .75, 520)) return
    running = to.animate([
      { translate, opacity }, { opacity: 1, offset: .56 },
      { translate: '0px 0px', opacity: 1 }
    ], { duration: Math.min(370, 168 + Math.sqrt(distance) * 12), easing: seatCurve })
    running.id = 'vq-title'
    watchMotion(running)
  }
}

// Carry a single check or selection background across row changes. Each
// change samples the *moving* mark first, including during a reversal.
export function rowTransfer(signal: AbortSignal) {
  let marker: HTMLElement | undefined, flight: Animation | undefined
  const clear = () => {
    marker?.parentElement?.removeAttribute('data-vq-mark')
    marker?.remove()
    marker = undefined
    flight?.cancel()
    flight = undefined
  }
  signal.addEventListener('abort', clear, { once: true })
  return (previous: Element | null, next: HTMLElement, change: () => void) => {
    if (previous === next) return
    if (!previous || !next.animate || !motionAllowed() || signal.aborted) {
      clear()
      return change()
    }
    const mid = marker?.getBoundingClientRect()
    const sheen = marker && getComputedStyle(marker).backgroundPosition
    const opacity = marker ? getComputedStyle(marker).opacity : '1'
    const moving = mid?.width && mid.height ? mid : undefined
    const first = previous.getBoundingClientRect()
    const from = moving ?? first
    const visible = visibleAnchor(moving ? marker! : previous, from) && !previous.closest('details:not([open]),[inert]')
    clear()
    change()
    const last = next.getBoundingClientRect()
    if (signal.aborted || !visibleAnchor(next, last)) return
    marker = document.createElement('i')
    marker.setAttribute('aria-hidden', 'true')
    marker.className = 'vq-nav-mark'
    next.setAttribute('data-vq-mark', '')
    next.append(marker)
    const end = marker.getBoundingClientRect()
    const to = moving ? end : last
    const plan = motionPlan('selection', visible ? from : null, to)
    if (plan.mode === 'still') return clear()
    const { distance, translate } = delta(from, to)
    const stretch = Math.min(.075, distance / 1200)
    const a = marker.animate(plan.mode === 'fade' ? [{ opacity: .68 }, { opacity: 1 }] : [
      { translate, opacity, backgroundPosition: sheen || '-90% 0%', scale: moving ? moving.width / (end.width || 1) + ' ' + moving.height / (end.height || 1) : '1 1' },
      { scale: (1 - stretch * .38) + ' ' + (1 + stretch), offset: .5 },
      { translate: '0px 0px', opacity: 1, scale: '1 1', backgroundPosition:'190% 0%' }
    ], { duration: plan.duration, easing: seatCurve })
    flight = a
    a.id = 'vq-mark'
    watchMotion(a)
    const done = () => { if (flight === a) clear() }
    void a.finished.then(done, done)
  }
}

// Start the reveal directly below the selected label. Clip a single panel,
// keeping its text at the final size and respecting physical RTL positions.
export function tabArrival(root: HTMLElement, signal: AbortSignal) {
  let flight: Animation | undefined
  let left = 0, right = 0, closed = 1
  signal.addEventListener('abort', () => flight?.cancel(), { once: true })
  return (panel: HTMLElement) => {
    const progress = flight?.effect?.getComputedTiming().progress ?? 1
    flight?.cancel()
    if (!motionAllowed() || signal.aborted || !panel.animate) return
    const tab = root.querySelector('[role=tab][aria-selected=true]')?.getBoundingClientRect()
    const bounds = panel.getBoundingClientRect()
    if (!tab || !tab.width || !visibleBox(bounds)) return
    if (progress < 1) {
      left *= 1 - progress
      right *= 1 - progress
      closed *= 1 - progress
    } else {
      left = Math.min(8, Math.max(0, tab.left - bounds.left) * .03)
      right = Math.min(8, Math.max(0, bounds.right - tab.right) * .03)
      closed = 1
    }
    const clipPath = 'inset(0 ' + right + 'px 0 ' + left + 'px)'
    flight = panel.animate([
      { clipPath, opacity: 1 - .24 * closed },
      { clipPath: 'inset(0)', opacity: 1 }
    ], { duration: adaptive.change * (.6 + .4 * progress), easing: revealCurve })
    flight.id = 'vq-tab-reveal'
    watchMotion(flight)
  }
}

// A row is inside a clipped, moving scrollport. On pop, take its resting
// coordinates out of the parallax transform and draw the returning text in
// the shared header plane. The original link keeps its accessible name.
function returningLabel(list: HTMLElement, row: HTMLElement) {
  const stage = list.parentElement!
  const slide = new DOMMatrixReadOnly(getComputedStyle(list).transform)
  const start = stage.getBoundingClientRect(), end = row.getBoundingClientRect()
  const ink = document.createElement('span')
  ink.className = 'vq-return-label'
  ink.setAttribute('aria-hidden', 'true')
  ink.style.left = end.left - start.left - slide.e + 'px'
  ink.style.top = end.top - start.top - slide.f + 'px'
  ink.textContent = row.textContent
  stage.append(ink)
  return ink
}

// The back button is carried by the moving article. Only reveal it on
// the header side of the travelling title, even for large type and RTL.
// Both paths have the same easing, so their clearance is linear in the
// eased progress. Reversing midway recovers the identical opacity.
function backButton(list: HTMLElement, first: DOMRect, last: DOMRect, forward: boolean, timing: KeyframeAnimationOptions) {
  const stage = list.parentElement!
  const page = stage.querySelector(':scope > article')
  const button = page?.querySelector('a')
  if (!button || !page) return
  const rtl = getComputedStyle(list).direction === 'rtl'
  const box = stage.getBoundingClientRect(), sheet = page.getBoundingClientRect()
  const arrow = button.getBoundingClientRect()
  const x = rtl ? -arrow.left : arrow.right
  const movement = (rtl ? sheet.right - box.right : box.left - sheet.left) + (forward ? 0 : sheet.width)
  const start = (rtl ? -first.right : first.left) - x - 5
  const end = (rtl ? -last.right : last.left) - x - movement - 5
  const frame = (offset: number) => ({
    offset, opacity: Math.max(0, Math.min(1, (start + (end - start) * offset) / 32))
  })
  const stops = [0, 32].map(n => (n - start) / (end - start)).filter(t => t > 0 && t < 1)
  return button.animate([frame(0), ...stops.sort((a,b) => a - b).map(frame), frame(1)], timing)
}

export function stackTitle(list: HTMLElement, heading: HTMLElement, signal: AbortSignal) {
  let current: { target: HTMLElement, stop: () => void } | undefined
  signal.addEventListener('abort', () => current?.stop(), { once: true })
  return (row: HTMLElement | undefined | null, forward: boolean, change: () => void) => {
    const source = current?.target.textContent === row?.textContent ? current?.target : undefined
    const first = row && !signal.aborted && motionAllowed() && textFrame(source ?? (forward ? row : heading))
    current?.stop()
    change()
    if (!first || signal.aborted || !list.getAnimations) return
    const page = list.getAnimations().find(a => a.effect instanceof KeyframeEffect &&
      a.effect.getKeyframes().some(frame => frame.transform && frame.opacity))
    const timing = page?.effect?.getTiming()
    if (!timing || !row || !list.parentElement) return
    const target = forward ? heading : returningLabel(list, row)
    const last = textFrame(target)
    if (!last) {
      if (!forward) target.remove()
      return
    }
    const { translate } = delta(first, last)
    const clock = { duration: Number(timing.duration), easing: timing.easing || seatCurve }
    const arrow = backButton(list, first, last, forward, clock)
    row.setAttribute('data-vq-handoff', '')
    const move = target.animate([
      { translate, scale: String(first.width / last.width) }, { translate: '0px 0px', scale: '1' }
    ], clock)
    move.id = 'vq-title'
    const restore = forward ? null : heading.animate([
      { opacity: 0 }, { opacity: 0, offset: .42 }, { opacity: 1 }
    ], clock)
    const stop = () => {
      if (current?.stop !== stop) return
      current = undefined
      row.removeAttribute('data-vq-handoff')
      if (!forward) target.remove()
      move.cancel()
      arrow?.cancel()
      restore?.cancel()
    }
    current = { target, stop }
    watchMotion(move)
    void move.finished.then(stop, stop)
  }
}
