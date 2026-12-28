import { stack as msFor } from '../tokens/timing.js'
import { interruption } from './preferences.js'
import { motionAllowed as enabled } from './preferences.js'
import { motion } from '../tokens/index.js'

// One bounded group per transition. Never wait for playback to change focus,
// the active page or an input value. A cancelled group owns no callbacks.
function group(signal: AbortSignal) {
  const active = new Set<Animation>()
  const stop = () => {
    watcher.disconnect()
    for (const item of active) item.cancel()
    active.clear()
  }
  const watcher = interruption(() => stop())
  signal.addEventListener('abort', stop, { once: true })
  function play(target: Element, from: Keyframe, to: Keyframe, frames?: Keyframe[]) {
    if (!active.size) watcher.start()
    const item = target.animate(frames ?? [from, to], { duration: motion.morph.ms, easing: 'cubic-bezier(.2,.76,.27,1)' })
    active.add(item)
    item.onfinish = item.oncancel = () => {
      active.delete(item)
      if (!active.size) watcher.disconnect()
    }
    return item
  }
  return { stop, play, progress: () => active.values().next().value?.effect?.getComputedTiming().progress ?? 1 }
}

/** A tab changes its panel in place. A quick reversal should not dim
 * the new page as much as a fresh selection. */
export function tabMotion(signal: AbortSignal) {
  const run = group(signal)
  return (panel: HTMLElement) => {
    const progress = run.progress()
    run.stop()
    if (signal.aborted || !panel.animate || !enabled()) return
    run.play(panel, { opacity: .9 - .18 * progress }, { opacity: 1 })
  }
}

export function contentMotion(signal: AbortSignal) {
  const run = group(signal)
  return (target: HTMLElement, delta: number, distance = 12) => {
    const progress = run.progress()
    run.stop()
    if (!delta || signal.aborted || !target.animate || !enabled()) return
    const rtl = target.closest('[dir]')?.getAttribute('dir') === 'rtl'
    const offset = Math.sign(delta) * distance * (rtl ? -1 : 1) * (.4 + .6 * progress)
    run.play(target,
      { opacity: .76 - .38 * progress, transform: 'translateX(' + offset + 'px)' },
      { opacity: 1, transform: 'translateX(0)' })
  }
}

function snapshot(items: HTMLElement[]) {
  return items.map(item => {
    const box = item.getBoundingClientRect()
    return { item, x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width, h: box.height,
      opacity: box.width ? Number(getComputedStyle(item).opacity) : 0 }
  })
}

// Cancel the parent's scale throughout a large collapse. A linear interpolation
// between two reciprocal scales would enlarge a 26px icon to over 60px halfway.
const intervals = 12
function compensate(sx: number, sy: number, dx: number, dy: number, first: number, last = 1, width = 1) {
  return Array.from({ length: intervals + 1 }, (_, i) => {
    const p = i / intervals
    const x = 1 + (sx - 1) * (1 - p), y = 1 + (sy - 1) * (1 - p)
    const tx = dx * (1 - p) * sx / x, ty = dy * (1 - p) * sy / y
    const w = (width + (1-width)*p) / x
    return { transform: `translate(${tx}px,${ty}px) scale(${w},${1/y})`, opacity: first + (last-first)*p }
  })
}

// The compositor interpolates adjacent keyframes. Taking an exact inverse
// at an intermediate time would put a projected edge ahead of its control.
function childTransform(scale: number, p: number, compensated: boolean, width = 1) {
  if (!compensated) return { scale:1 + (1 / scale - 1) * (1-p), shift:1-p }
  const i = Math.min(intervals - 1, Math.floor(p * intervals)), t = p * intervals - i
  const a = 1 - i / intervals, b = 1 - (i+1) / intervals
  const from = (1-t) / (1 + (scale-1)*a), to = t / (1 + (scale-1)*b)
  const shift = from*a + to*b
  return { scale:from + to + (width-1)*shift, shift:scale * shift }
}

/** Swap a search field and its resting face. Share the leading edge, keep
 * typography at 1x and continue from the current width on a reversal. */
export function fieldMotion(signal: AbortSignal) {
  const run = group(signal)
  return (from: HTMLElement, to: HTMLElement, swap: () => void) => {
    if (!enabled() || signal.aborted || !to.animate) return swap()
    const start = from.getBoundingClientRect()
    run.stop()
    swap()
    const end = to.getBoundingClientRect()
    if (!start.width || !end.width) return
    const x = start.left - end.left + (start.width - end.width) / 2
    const y = start.top - end.top + (start.height - end.height) / 2
    const scale = start.width / end.width
    run.play(to, { transform: `translate(${x}px,${y}px) scaleX(${scale})` }, { transform: 'none' })
    const frames = compensate(scale,1,0,0,1)
    for (const child of to.children) {
      if (!child.hasAttribute('hidden')) run.play(child, {}, {}, frames)
    }
  }
}

// A sibling optical surface can follow the same animation clock. Reuse
// the measured end boxes instead of forcing layout on every animation tick.
type Position = { x: number, y: number, w: number, h: number }
type Projection = { animation: Animation, at: (progress: number) => Position }
let projections: WeakMap<HTMLElement, Projection | null> | undefined
export function followLayout(element: HTMLElement, signal: AbortSignal) {
  const map = projections ??= new WeakMap()
  map.set(element,null)
  signal.addEventListener('abort', () => map.delete(element), { once:true })
  return () => map.get(element)
}

function project(element: HTMLElement, animation: Animation, at: Projection['at']) {
  const map = projections
  if (!map?.has(element)) return
  map.set(element,{ animation, at })
  const clear = () => { if (map.get(element)?.animation === animation) map.set(element,null) }
  void animation.finished.then(clear,clear)
}

// Only measure before and after a discrete layout change. The new buttons
// remain live. Compensate for the container scale so type never stretches.
export function layoutMotion(bar: HTMLElement, signal: AbortSignal) {
  const run = group(signal)
  return (change: () => void) => {
    if (signal.aborted || !bar.animate || !enabled() || bar.childElementCount > 9) return change()
    const items = [bar, ...bar.querySelectorAll<HTMLElement>(':scope > :is(button,a,span:not([aria-hidden]),input,output,.vq-adjust-range,.vq-playing,.vq-track-tabs,[data-seekbar])')]
    const before = snapshot(items)
    run.stop()
    change()
    const after = snapshot(items)
    const first = before[0]!, last = after[0]!
    if (!first.w || !first.h || !last.w || !last.h) return
    const sx = first.w / last.w, sy = first.h / last.h
    const dx = first.x - last.x, dy = first.y - last.y
    const parent = (p: number) => ({
      x:last.x + dx * (1-p), y:last.y + dy * (1-p),
      w:last.w + (first.w-last.w) * (1-p), h:last.h + (first.h-last.h) * (1-p)
    })
    if (sx !== 1 || sy !== 1 || dx || dy) {
      const animation = run.play(bar,
        { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})` }, { transform: 'none' })
      project(bar, animation, parent)
    }
    for (let i = 1; i < after.length; i++) {
      const a = before[i]!, b = after[i]!
      if (!b.w || !b.h) continue
      const x = a.w ? (a.x - first.x) / sx - (b.x - last.x) : 0
      const y = a.h ? (a.y - first.y) / sy - (b.y - last.y) : 0
      const from = `translate(${x}px,${y}px) scale(${1 / sx},${1 / sy})`
      // A relabelled tool changes its own width as well as the bar's. Keep
      // its presented edges on interruption and unscale the new glyphs.
      const tool = b.item.matches('.vq-toolgroup > button')
      const width = tool && a.w ? a.w / b.w : 1
      const frames = tool || Math.min(sx,sy) < .6 || Math.max(sx,sy) > 1.65
        ? compensate(sx, sy, x, y, a.opacity, b.opacity, width) : undefined
      const animation = run.play(b.item, { transform: from, opacity: a.w ? .78 : 0 }, { transform: 'none', opacity: b.opacity }, frames)
      if (Math.abs(width - 1) > .005) {
        const ink = compensate(width,1,0,0,.38)
        for (const child of b.item.children) run.play(child, {}, {}, ink)
      }
      if (projections?.has(b.item)) project(b.item, animation, p => {
        const box = parent(p), kx = box.w / last.w, ky = box.h / last.h
        const rx = childTransform(sx,p,!!frames,width), ry = childTransform(sy,p,!!frames)
        return {
          x:box.x + (b.x - last.x + x * rx.shift) * kx,
          y:box.y + (b.y - last.y + y * ry.shift) * ky,
          w:b.w * kx * rx.scale, h:b.h * ky * ry.scale
        }
      })
    }
  }
}

// Keep both real pages during a push. A rapid back action starts at the
// current offset instead of replaying a second full-width transition.
export function stackMotion(list: HTMLElement, detail: HTMLElement, signal: AbortSignal) {
  let active: Animation[] = []
  let open = false, start = 0
  const watcher = interruption(() => settle())
  const settle = () => {
    watcher.disconnect()
    for (const a of active) { a.onfinish = null; a.cancel() }
    active = []
    list.hidden = open
    detail.hidden = !open
  }
  signal.addEventListener('abort', settle, { once: true })
  return (next: boolean, animated: boolean) => {
    const changed = open !== next
    const t = active[0]?.effect?.getComputedTiming().progress ?? 1
    const initial = start + (Number(open) - start) * t
    start = initial
    open = next
    settle()
    list.inert = next
    detail.inert = !next
    if (!animated || !changed || !enabled() || !list.animate || signal.aborted) return
    list.hidden = detail.hidden = false
    const sign = getComputedStyle(list).direction === 'rtl' ? -1 : 1
    const offset = (x: number) => `translateX(${x * sign}%)`
    const distance = Math.abs(Number(next) - initial)
    if (distance < .005) return settle()
    const timing = { duration: msFor.base + msFor.distance * distance, easing: 'cubic-bezier(.2,.94,.32,1)', fill: 'both' as const }
    const front = (v: number) => ({ transform: offset(100 - 100 * v) })
    const back = (v: number) => ({ transform: offset(-30 * v), opacity: 1 - .33 * v })
    const push = detail.animate([front(initial), front(Number(next))], timing)
    active = [push, list.animate([back(initial), back(Number(next))], timing)]
    push.onfinish = settle
    watcher.start()
  }
}
