import { rubber, type Skin } from '../../core/elastic.js'
import { motionAllowed } from '../../dom/preferences.js'
import { controlMotion } from '../../tokens/index.js'
import { seatCurve } from '../../tokens/timing.js'
import { play } from '../shared/value-motion.js'

// The surviving chips have their own FLIP motion. Fold the line they leave
// behind as well, so the result count and following controls don't jump.
export function removeChip(chip: HTMLElement, signal: AbortSignal) {
  const row = chip.parentElement
  if (!row?.matches('.vq-row') || !row.animate || !motionAllowed()) return chip.remove()
  // Use the row's CSS height. offsetHeight rounds in-flight subpixels
  // and includes padding even when the host uses content-box sizing.
  const height = () => parseFloat(getComputedStyle(row).height)
  const from = height()
  row.getAnimations().find(a => a.id === 'vq-chip-fold')?.cancel()
  chip.remove()
  const to = height()
  if (!(from > to)) return
  const frame = (value: number) => ({ height: value + 'px', alignContent: 'flex-start' })
  const fold = play(row, [frame(from), frame(to)], controlMotion.morph.ms, seatCurve, signal)
  fold.id = 'vq-chip-fold'
}

// A chip can travel above the other filters. Only the moving control owns
// a lens. Siblings keep their native paint, hit boxes and stacking order.
export const chipSurfaces = /* @__PURE__ */ new WeakMap<HTMLElement,typeof chipSurface>()

export function registerChips(root: HTMLElement, signal: AbortSignal) {
  if (signal.aborted) return
  const chips = root.querySelectorAll<HTMLElement>('.vq-chip')
  for (const chip of chips) chipSurfaces.set(chip,chipSurface)
  signal.addEventListener('abort',()=>{
    for (const chip of chips) chipSurfaces.delete(chip)
  },{once:true})
}

function axis(origin: number, d: number, low: number, high: number, range: number) {
  // Only travel beyond the group resists. A regrab starts at the
  // visible location, even halfway through the return spring.
  const start = d>0 ? Math.max(high,origin) : Math.min(low,origin)
  const x = origin + d*.94
  if (d>0 ? x<=start : x>=start) return x
  return start + rubber(x-start,range-Math.max(0,origin-high,low-origin))
}

function chipSurface(node: HTMLElement, cancel: () => void) {
  const row = node.parentElement
  if (!row || !getComputedStyle(node).getPropertyValue('--vq-chip-glass')) return
  const chips = row.querySelectorAll<HTMLElement>(':scope > .vq-chip:not([hidden])')
  if (chips.length<2) return
  const base = node.getBoundingClientRect()
  const x = base.x + base.width/2, y = base.y + base.height/2
  let left = 0, right = 0, top = 0, bottom = 0
  for (const chip of chips) {
    if (chip===node) continue
    const b = chip.getBoundingClientRect()
    if (!b.width || !b.height) continue
    const dx = b.x+b.width/2-x, dy = b.y+b.height/2-y
    left = Math.min(left,dx)
    right = Math.max(right,dx)
    top = Math.min(top,dy)
    bottom = Math.max(bottom,dy)
  }
  const observer = new MutationObserver(cancel)
  observer.observe(row,{childList:true,subtree:true,attributeFilter:['hidden','dir','aria-disabled','disabled']})
  function track(next: Skin, dx: number, dy: number, origin?: Skin) {
    next.x = axis(origin?.x ?? 0,dx,left,right,base.height*.54)
    next.y = axis(origin?.y ?? 0,dy,top,bottom,base.height*.35)
    // Keep the icons and caption aligned within a gently stretching rim.
    const retain = origin ? Math.max(0,1-Math.hypot(dx,dy)/18) : 0
    next.xx = 1 + .5*(next.xx-1+((origin?.xx ?? 1)-1)*retain)
    next.yy = 1 + .5*(next.yy-1+((origin?.yy ?? 1)-1)*retain)
    next.xy = 0
  }
  return {track,clear:()=>observer.disconnect()}
}
