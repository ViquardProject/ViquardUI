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
  }
  return { stop, play, progress: () => active.values().next().value?.effect?.getComputedTiming().progress ?? 1 }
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
    return { item, x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width, h: box.height }
  })
}

// Cancel the parent's scale throughout a large collapse. A linear interpolation
// between two reciprocal scales would enlarge a 26px icon to over 60px halfway.
function compensate(sx: number, sy: number, dx: number, dy: number, visible: boolean) {
  return Array.from({ length: 13 }, (_, i) => {
    const p = i / 12
    const x = 1 + (sx - 1) * (1 - p), y = 1 + (sy - 1) * (1 - p)
    const tx = dx * (1 - p) * sx / x, ty = dy * (1 - p) * sy / y
    return { transform: `translate(${tx}px,${ty}px) scale(${1/x},${1/y})`, opacity: visible ? 1 : p }
  })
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
    const frames = compensate(scale,1,0,0,true)
    for (const child of to.children) {
      if (!child.hasAttribute('hidden')) run.play(child, {}, {}, frames)
    }
  }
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
    if (sx !== 1 || sy !== 1 || dx || dy) run.play(bar,
      { transform: `translate(${dx}px,${dy}px) scale(${sx},${sy})` }, { transform: 'none' })
    for (let i = 1; i < after.length; i++) {
      const a = before[i]!, b = after[i]!
      if (!b.w || !b.h) continue
      const x = a.w ? (a.x - first.x) / sx - (b.x - last.x) : 0
      const y = a.h ? (a.y - first.y) / sy - (b.y - last.y) : 0
      const from = `translate(${x}px,${y}px) scale(${1 / sx},${1 / sy})`
      const frames = Math.min(sx,sy) < .6 || Math.max(sx,sy) > 1.65
        ? compensate(sx, sy, x, y, !!a.w) : undefined
      run.play(b.item, { transform: from, opacity: a.w ? .78 : 0 }, { transform: 'none', opacity: 1 }, frames)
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
