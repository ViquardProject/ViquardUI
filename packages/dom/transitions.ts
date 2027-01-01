import { adaptive, revealCurve, stack as msFor } from '../tokens/timing.js'
import { interruption } from './preferences.js'
import { motionAllowed as enabled } from './preferences.js'
import { motion } from '../tokens/index.js'

type Rect = Pick<DOMRect, 'left' | 'top' | 'width' | 'height'>
type Plan = { mode: 'still' | 'fade' | 'move', duration: number }
const still: Plan = { mode:'still', duration:0 }
const fade = (): Plan => ({ mode:'fade', duration:adaptive.fade })

function overlap(a: number, w: number, b: number, span: number) {
  const amount = Math.min(a + w, b + span) - Math.max(a, b)
  return w >= 1 && span >= 1 && amount >= .35 * Math.min(w, span)
}
function inside(box: Rect, clip: Rect) {
  return overlap(box.left, box.width, clip.left, clip.width) && overlap(box.top, box.height, clip.top, clip.height)
}
function viewport(clip?: Rect) {
  const {offsetLeft:left, offsetTop:top, width, height} = window.visualViewport ??
    {offsetLeft:0, offsetTop:0, width:innerWidth, height:innerHeight}
  if (!clip) return { left, top, width, height }
  const x = Math.max(clip.left, left), y = Math.max(clip.top, top)
  return { left:x, top:y, width:Math.min(left + width, clip.left + clip.width) - x,
    height:Math.min(top + height, clip.top + clip.height) - y }
}
export function visibleBox(box: Rect, clip?: Rect) {
  return inside(box, viewport(clip))
}

// Keep short travel continuous. Fade across a discontinuity (e.g. a scrolled
// viewport, a distant row or a large resize) and skip hidden destinations.
export function motionPlan(kind: 'gallery' | 'layout' | 'selection', from: Rect | null | undefined,
  to: Rect, clip?: Rect, forceFade = false): Plan {
  if (!enabled()) return still
  const view = viewport(clip)
  if (!inside(to, view)) return still
  if (!from || forceFade || !inside(from, view)) return fade()
  const dw = from.width - to.width, dh = from.height - to.height
  const dx = Math.abs(from.left - to.left + dw / 2), dy = Math.abs(from.top - to.top + dh / 2)
  const distance = Math.hypot(dx, dy)
  if (distance < .5 && Math.abs(dw) < .5 && Math.abs(dh) < .5) return still
  const gallery = kind === 'gallery', selection = kind === 'selection'
  if (selection && dx >= (from.width + to.width) / 2 && dy >= (from.height + to.height) / 2 ||
    !selection && (Math.abs(dw) > .5 * Math.min(from.width, to.width) ||
      Math.abs(dh) > .5 * Math.min(from.height, to.height))) return fade()
  const x = gallery ? view.width * .68 : Math.min(480, view.width * .94)
  const y = gallery ? view.height * .44 : Math.min(360, view.height * .9)
  return Math.hypot(dx / x, dy / y) > 1 ? fade()
    : { mode:'move', duration:Math.min(gallery ? 320 : 270, adaptive.fade + 7 * Math.sqrt(distance)) }
}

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
  function play(target: Element, from: Keyframe, to: Keyframe, frames?: Keyframe[], duration?: number) {
    if (!active.size) watcher.start()
    const item = target.animate(frames ?? [from, to], { duration: duration ?? motion.morph.ms, easing: duration ? revealCurve : 'cubic-bezier(.2,.76,.27,1)' })
    active.add(item)
    item.onfinish = item.oncancel = () => {
      active.delete(item)
      if (!active.size) watcher.disconnect()
    }
    return item
  }
  return { stop, play, current: () => active.values().next().value }
}

export function contentMotion(signal: AbortSignal) {
  const run = group(signal)
  return (target: HTMLElement, delta: number, distance = 8) => {
    if (signal.aborted || !target.animate || !enabled() || !target.isConnected) return run.stop()
    if (!delta) return
    if (target.getAnimations().some(a => a.id === 'vq-morph-content')) return run.stop()
    const box = target.getBoundingClientRect()
    if (!visibleBox(box)) return run.stop()
    const previous = run.current()
    const reversing = (previous?.effect as KeyframeEffect | null)?.target === target &&
      (previous?.playState === 'running' || previous?.playState === 'paused')
    const style = reversing ? getComputedStyle(target) : undefined
    const opacity = style?.opacity, translate = style?.translate
    run.stop()
    const base = getComputedStyle(target), alpha = Number(base.opacity)
    const from: Keyframe = { opacity: opacity ?? alpha * .76 }, to: Keyframe = { opacity: alpha }
    const shift = distance && Math.abs(delta) === 1 && base.translate === 'none' &&
      !target.matches('output,[role=status],[role=alert],[aria-live],input,textarea')
    if (base.translate === 'none' && (shift || translate && translate !== 'none')) {
      const offset = Math.sign(delta) * Math.min(Math.abs(distance), 10, box.width * .05)
      from.translate = translate ?? (base.direction === 'rtl' ? -offset : offset) + 'px 0px'
      to.translate = '0px 0px'
    }
    const duration = reversing ? adaptive.exit : shift ? adaptive.change : adaptive.fade
    run.play(target, from, to, undefined, duration).id = 'vq-change'
  }
}

export function tabMotion(signal: AbortSignal) {
  const change = contentMotion(signal)
  return (panel: HTMLElement) => change(panel, 1, 0)
}

function snapshot(items: HTMLElement[]) {
  return items.map(item => {
    const box = item.getBoundingClientRect()
    return { item, box, x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width, h: box.height,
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
  function change(from: HTMLElement, to: HTMLElement, swap: () => void, detached = false) {
    if (!enabled() || signal.aborted || !to.animate) { run.stop(); return swap() }
    const start = detached ? undefined : from.getBoundingClientRect()
    run.stop()
    swap()
    if (!start) {
      if (enabled() && !signal.aborted) run.play(to, { opacity:.72 }, { opacity:1 }, undefined, adaptive.fade)
      return
    }
    const end = to.getBoundingClientRect()
    if (signal.aborted || !enabled() || !visibleBox(start) || !visibleBox(end)) return
    const x = start.left - end.left + (start.width - end.width) / 2
    const y = start.top - end.top + (start.height - end.height) / 2
    const scale = start.width / end.width
    // A detached search surface may be across the viewport. Do not pan
    // live text over intervening controls or stretch it out of an icon.
    if (Math.abs(y) > 64 || Math.abs(x) > 320 || scale < .25 || scale > 4) {
      run.play(to, { opacity: .72 }, { opacity: 1 }, undefined, adaptive.fade)
      return
    }
    run.play(to, { transform: `translate(${x}px,${y}px) scaleX(${scale})` }, { transform: 'none' })
    const frames = compensate(scale,1,0,0,1)
    for (const child of to.children) {
      if (!child.hasAttribute('hidden')) run.play(child, {}, {}, frames)
    }
  }
  return Object.assign(change, { stop: run.stop })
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
    if (signal.aborted || !bar.animate || !enabled() || bar.childElementCount > 9) { run.stop(); return change() }
    const items = [bar, ...bar.querySelectorAll<HTMLElement>(':scope > :is(button,a,span:not([aria-hidden]),input,output,.vq-adjust-range,.vq-playing,.vq-track-tabs,[data-seekbar])')]
    const before = snapshot(items), scrollLeft = scrollX, scrollTop = scrollY
    run.stop()
    change()
    if (signal.aborted || !enabled() || !bar.isConnected || Math.abs(scrollLeft - scrollX) + Math.abs(scrollTop - scrollY) > 1) return
    const after = snapshot(items)
    const first = before[0]!, last = after[0]!
    if (!visibleBox(first.box) || !visibleBox(last.box)) return
    const sx = first.w / last.w, sy = first.h / last.h
    const dx = first.x - last.x, dy = first.y - last.y
    const parent = (p: number) => ({
      x:last.x + dx * (1-p), y:last.y + dy * (1-p),
      w:last.w + (first.w-last.w) * (1-p), h:last.h + (first.h-last.h) * (1-p)
    })
    const resized = Math.abs(first.w - last.w) + Math.abs(first.h - last.h) >= .5
    const moved = resized || Math.hypot(dx, dy) >= .5
    if (moved) {
      const animation = run.play(bar,
        { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})` }, { transform: 'none' })
      project(bar, animation, parent)
    }
    for (let i = 1; i < after.length; i++) {
      const a = before[i]!, b = after[i]!
      if (!b.w || !b.h) continue
      const x = a.w ? (a.x - first.x) / sx - (b.x - last.x) : 0
      const y = a.h ? (a.y - first.y) / sy - (b.y - last.y) : 0
      if (!resized && !(moved && projections?.has(b.item)) && Math.hypot(x, y, a.w-b.w, a.h-b.h) < .5 &&
        Math.abs(a.opacity - b.opacity) < .005) continue
      const from = `translate(${x}px,${y}px) scale(${1 / sx},${1 / sy})`
      // A relabelled tool changes its own width as well as the bar's. Keep
      // its presented edges on interruption and unscale the new glyphs.
      const tool = b.item.matches('.vq-toolgroup > button')
      const width = tool && a.w ? a.w / b.w : 1
      const frames = tool || Math.min(sx,sy) < .6 || Math.max(sx,sy) > 1.65
        ? compensate(sx, sy, x, y, a.opacity, b.opacity, width) : undefined
      const animation = run.play(b.item, { transform: from, opacity: a.opacity }, { transform: 'none', opacity: b.opacity }, frames)
      if (Math.abs(width - 1) > .005) {
        const ink = compensate(width,1,0,0,.76)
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
    // The pages share one stationary material. Clip the outgoing ink
    // exactly at the leading edge of the incoming page, also on reversal.
    const back = (v: number) => ({
      transform: offset(-30 * v), opacity: 1 - .33 * v,
      clipPath: sign > 0 ? `inset(0 ${70 * v}% 0 0)` : `inset(0 0 0 ${70 * v}%)`
    })
    const push = detail.animate([front(initial), front(Number(next))], timing)
    active = [push, list.animate([back(initial), back(Number(next))], timing)]
    push.onfinish = settle
    watcher.start()
  }
}
