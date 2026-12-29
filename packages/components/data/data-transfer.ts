import { motionPlan } from '../../dom/transitions.js'
import { motionAllowed, watchMotion } from '../../dom/preferences.js'
import { adaptive, seatCurve } from '../../tokens/timing.js'

// Sample before the sort direction changes. The symbol and the selection
// background use one timing, even on a reversal shortened by the browser.
export function symbolTransfer(signal: AbortSignal, marker?: HTMLElement) {
  let active: Animation | undefined, plate: Animation | undefined
  function stop() {
    active?.cancel()
    plate?.cancel()
  }
  signal.addEventListener('abort', stop, { once: true })
  return (previous?: Element | null, next?: Element | null, update?: () => void) => {
    if (previous === next && !update) return
    const first = previous?.getBoundingClientRect()
    const pose = previous && !marker ? getComputedStyle(previous).transform : 'none'
    const scale = previous ? getComputedStyle(previous).scale : 'none'
    stop()
    update?.()
    if (!first?.width || !next?.animate || signal.aborted || !motionAllowed()) return
    const last = next.getBoundingClientRect()
    const plan = motionPlan('selection', first, last, marker?.parentElement?.getBoundingClientRect())
    if (plan.mode !== 'move' && (marker || !update || previous !== next || !last.width)) return
    const x = first.left - last.left + (first.width - last.width) / 2
    const y = first.top - last.top + (first.height - last.height) / 2
    const timing = { duration: plan.duration || adaptive.change, easing: seatCurve }
    const translate = x + 'px ' + y + 'px'
    active = next.animate([
      { translate, transform: pose, scale },
      { translate: '0px 0px', transform: marker ? 'none' : getComputedStyle(next).transform, scale: 1 }
    ], timing)
    active.id = 'vq-symbol'
    watchMotion(active)
    if (marker) {
      plate = marker.animate([{ translate }, { translate: '0px 0px' }], timing)
      plate.id = 'vq-list-marker'
      watchMotion(plate)
    }
  }
}

// In a complete reversal the centres of every row would otherwise coincide
// on the same frame. Bring upper slots in first and mask the ink crossing
// underneath. Only the live table rows move, with no duplicate cell text.
export function sortRows(signal: AbortSignal) {
  const active: Animation[] = []
  const stop = () => { for (const animation of active.splice(0)) animation.cancel() }
  signal.addEventListener('abort', stop, { once: true })
  const read = (row: HTMLTableRowElement) => ({
    top: row.getBoundingClientRect().top, backgroundColor: getComputedStyle(row).backgroundColor,
  })
  return (rows: HTMLTableRowElement[], change: () => void) => {
    const enabled = !signal.aborted && rows.length > 1 && rows.length <= 8 && typeof rows[0]!.animate === 'function' && motionAllowed()
    const before = enabled && rows.map(read)
    stop()
    change()
    if (!before || signal.aborted || !motionAllowed()) return
    const after = rows.map(read)
    if (!after.some((item, i) => Math.abs(before[i]!.top - item.top) > .25)) return
    rows.forEach((row, i) => {
      const a = before[i]!, b = after[i]!
      const translate = '0px ' + (a.top - b.top) + 'px'
      const delay = i / (rows.length - 1) * .33
      const backgroundColor = 'var(--vq-surface)'
      const animation = row.animate([
        { translate, backgroundColor: a.backgroundColor },
        { translate, backgroundColor, offset: .035 },
        { translate, backgroundColor, offset: .04 + delay, easing: seatCurve },
        { translate: '0px 0px', backgroundColor, offset: .56 + delay },
        { translate: '0px 0px', backgroundColor, offset: .90 },
        { translate: '0px 0px', backgroundColor: b.backgroundColor },
      ], { duration: 332 })
      animation.id = 'vq-sort'
      active.push(animation)
      watchMotion(animation)
    })
  }
}

// The semantic value changes once. Animate the two actual grid tracks and
// separator together so the hit target stays under the moving handle.
export function dividerTravel(region: HTMLElement, handle: HTMLElement, signal: AbortSignal) {
  let grid: Animation | undefined, grip: Animation | undefined
  const split = region.classList.contains('vq-split')
  function stop(current: number) {
    if (!grid) return current
    const box = region.getBoundingClientRect()
    const rect = handle.getBoundingClientRect()
    grid.cancel()
    grip?.cancel()
    grid = grip = undefined
    if (!box.width) return current
    const p = (rect.x + rect.width / 2 - box.x) * 100 / box.width
    return getComputedStyle(region).direction === 'rtl' ? 100 - p : p
  }
  function play(from: number, to: number) {
    if (!split || !region.animate || signal.aborted || !motionAllowed()) return
    const delta = Math.abs(to - from)
    if (delta < .15) return
    const options = { duration: 168 + 22 * Math.sqrt(delta), easing: seatCurve }
    const range = [from, to]
    const a = region.animate(range.map(n => ({ gridTemplateColumns: n + '% minmax(0,1fr)' })), options)
    grip = handle.animate(range.map(n => ({ insetInlineStart: 'calc(' + n + '% - 20px)' })), options)
    grid = a
    grid.id = grip.id = 'vq-divider'
    watchMotion(grid)
    watchMotion(grip)
    const done = () => { if (grid === a) grid = grip = undefined }
    void a.finished.then(done, done)
  }
  signal.addEventListener('abort', () => stop(0), { once: true })
  return { stop, play }
}
