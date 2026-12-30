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

function arrowPose(arrow: Element) {
  const box = arrow.getBoundingClientRect()
  const { transform, scale, opacity } = getComputedStyle(arrow)
  return { x:box.x+box.width/2, y:box.y+box.height/2, transform, scale, opacity }
}

// Rotate in place on the same heading. Across columns the chevron folds
// at its old position and opens in the new one. Never sweep across text.
function arrowFrames(a: ReturnType<typeof arrowPose>, b: ReturnType<typeof arrowPose>): Keyframe[] {
  const x = a.x-b.x, y = a.y-b.y
  const from = { translate:x+'px '+y+'px', transform:a.transform, scale:a.scale, opacity:a.opacity }
  const to = { translate:'0px 0px', transform:b.transform, scale:b.scale, opacity:b.opacity }
  if (Math.hypot(x,y)<1) return [{...from,easing:seatCurve},to]
  return [from,
    {...from,opacity:0,scale:.72,offset:.31},
    {...to,opacity:0,scale:.72,offset:.32,easing:seatCurve},to]
}

function rowPose(row: HTMLTableRowElement) {
  const { top,height } = row.getBoundingClientRect()
  const { opacity,pointerEvents } = getComputedStyle(row)
  return { top,height,opacity:Number(opacity),pointerEvents }
}

type RowPose = ReturnType<typeof rowPose>
const vertical = (y: number) => '0px '+y+'px'

// Each visible slot gives up its old text before accepting its new row.
// A reversal samples the actual positions, including partly returned rows.
// The long displacement happens at zero opacity; only a short local turn
// is visible, without copying text, changing backgrounds or clipping cells.
function rowFrames(before: RowPose[], after: RowPose[]) {
  const moves = before.map((start,i) => {
    const end = after[i]!
    const delta = start.top-end.top
    const old = after.findIndex(slot => Math.abs(slot.top-start.top)<slot.height/2)
    const turn = .21+.14*(Math.min(i,Math.max(0,old))%4)
    const leave = start.opacity ? turn : .01
    return { start,end,delta,leave,old }
  })
  return moves.map(({start,end,delta,leave,old},i): Keyframe[] | undefined => {
    const from = { translate:vertical(delta),opacity:start.opacity,pointerEvents:start.pointerEvents }
    const to = { translate:vertical(0),opacity:end.opacity,pointerEvents:end.pointerEvents }
    if (Math.abs(delta)<.1 && start.opacity===end.opacity) return
    if (Math.abs(delta)<start.height/2 && start.opacity) return [{...from,easing:seatCurve},to]
    const distance = Math.sign(delta)*Math.min(5,start.height*.12)
    // Refer to the slot, not the interrupted translation. Repeated sorts
    // cannot accumulate a few pixels of departure on every click.
    const origin = (after[old]?.top ?? start.top)-end.top
    let enter = leave
    for (const other of moves) if (other.old===i) enter=Math.max(enter,other.leave)
    enter += .01
    return [from,
      {...from,offset:Math.max(0,leave-.21),easing:'cubic-bezier(.42,0,1,1)'},
      {translate:vertical(origin-distance),opacity:0,pointerEvents:'none',offset:leave},
      {translate:vertical(distance),opacity:0,pointerEvents:'none',offset:enter,easing:seatCurve},
      {...to,offset:Math.min(1,enter+.36)},to]
  })
}

export function sortRows(body: HTMLTableSectionElement, signal: AbortSignal) {
  const active = new Set<Animation>()
  const stop = () => {
    for (const animation of active) animation.cancel()
    active.clear()
  }
  function play(el:Element, frames:Keyframe[], id:string, duration:number) {
    const animation = el.animate(frames,{duration,easing:'linear'})
    animation.id = id
    active.add(animation)
    watchMotion(animation)
    const done = () => {
      if (active.delete(animation) && !active.size && !signal.aborted && body.isConnected)
        body.dispatchEvent(new Event('vq-surface-settled',{bubbles:true}))
    }
    void animation.finished.then(done,done)
  }
  signal.addEventListener('abort', stop, { once:true })
  function run(rows: HTMLTableRowElement[], prior: Element|null, next: Element|null, change: () => void) {
    const enabled = !signal.aborted && typeof body.animate==='function' && motionAllowed()
    const visible = enabled ? rows.filter(row=>!row.hidden) : []
    const before = visible.length>1 && visible.length<=10 ? visible.map(rowPose) : []
    const arrow = enabled && prior && next && arrowPose(prior)
    stop()
    change()
    if (!enabled || signal.aborted || !motionAllowed()) return
    const frames = before.length ? rowFrames(before,visible.map(rowPose)) : []
    if (arrow && next) play(next,arrowFrames(arrow,arrowPose(next)),'vq-symbol',adaptive.change)
    frames.forEach((path,i)=>{ if (path) play(visible[i]!,path,'vq-sort',210) })
  }
  return {run,stop}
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
