import { union as msFor, contactCurve, seatCurve } from '../../tokens/timing.js'
import { aperture } from './nav-menu-desktop.js'
import { interruption } from '../../dom/preferences.js'
import { glassAllowed as motionAllowed } from '../../dom/preferences.js'

type Box = Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>
const ease = 'cubic-bezier(.2,.64,.28,1)'

/** Scale the glass in its own local coordinates. The two radii compensate
 * for the unequal axes so that a 40pt source never turns into a square. */
function pose(from: Box, to: Box, radius: number, offset: number, easing = 'linear'): Keyframe {
  const sx = from.width / to.width, sy = from.height / to.height
  const x = from.left - to.left, y = from.top - to.top
  return {
    offset, easing,
    transform: `translate(${x}px,${y}px) scale(${sx},${sy})`,
    borderRadius: `${radius / sx}px / ${radius / sy}px`,
  }
}

function mix(a: Box, b: Box, k: number): Box {
  const step = (x: number, y: number) => x + (y - x) * k
  return {
    left: step(a.left,b.left), top: step(a.top,b.top),
    width: step(a.width,b.width), height: step(a.height,b.height),
  }
}

function mobileFrames(source: Box, button: Box, dest: Box, radius: number, entering: boolean, up: boolean) {
  const sign = up ? -1 : 1
  const size = Math.min(button.height * 1.69, dest.width, dest.height)
  const bead = {
    left: button.left + (button.width - size) / 2,
    top: button.top + (button.height - size) / 2 + sign * size * .37,
    width: size, height: size,
  }
  // Keep the neck close to the actual control, including when the host is RTL.
  bead.left = Math.max(3,Math.min(innerWidth - size - 3,bead.left))
  const origin = (t:number, bezier?:string) => pose(source,dest,source.height/2,t,bezier)
  const full = (t:number, bezier?:string) => pose(dest,dest,radius,t,bezier)
  const round = (t:number, bezier?:string) => pose(bead,dest,size/2,t,bezier)
  // Match speed at the first join in units of the full path per cycle:
  // .032/.22 * .46/.35 and .968/.45 * .04/.45 both give ~.191.
  // Stop at the bead before changing axis, then crossfade the last outline.
  if (!entering) return [
    full(0,'cubic-bezier(.385,0,.65,.54)'), pose(mix(source,dest,.968),dest,radius + 5,.22,'cubic-bezier(.45,.04,.6,1)'),
    round(.67,contactCurve), { ...origin(.87,seatCurve), opacity: .98 },
    { ...origin(1), opacity: 0 },
  ]
  const halfway = mix(bead,dest,.64)
  return [
    { ...origin(0,'cubic-bezier(.44,.03,.79,.62)'), opacity:.3 },
    { ...round(.149,'cubic-bezier(.32,.03,.52,.8)'), opacity:1 },
    pose(halfway,dest,Math.min(halfway.width,halfway.height)*.44,.32,'cubic-bezier(.15,.53,.32,1)'),
    pose(mix(bead,dest,1.013),dest,radius + 9,.585,ease),
    pose(mix(bead,dest,.998),dest,radius,.84,ease), full(1),
  ]
}

function inkFrames(entering: boolean, rich: boolean): Keyframe[] {
  const soft = rich ? 'blur(3px)' : 'none'
  const clear = { opacity: 1, filter: 'none', transform:'none' }
  const hidden = { opacity:0, filter:soft, transform:'scale(1.21,1.16)' }
  return entering ? [hidden, { ...hidden,offset:.165 },
    { opacity: .48, filter:soft, transform:'scale(1.142,1.09)',offset:.30,easing:ease },
    { ...clear,offset:.6 }, clear] :
    [clear, { ...clear,offset:.14 }, { ...hidden,offset:.57 }, hidden]
}

function measure(panel: HTMLElement) {
  return { left:panel.offsetLeft, top:panel.offsetTop, width:panel.offsetWidth, height:panel.offsetHeight }
}

function transfers(pair: HTMLElement, trigger: HTMLElement, panel: HTMLElement, menu: HTMLElement, enter: boolean) {
  const desk = panel.hasAttribute('data-desktop')
  const up = panel.dataset.side === 'above'
  const duration = desk ? (enter ? msFor.enter : msFor.exit) : (enter ? msFor.touchEnter : msFor.touchExit)
  const timing = { duration, fill:'both' } as const
  if (desk) {
    // Only the ink and glass open from the toolbar. Keep the live commands
    // still so that a quick second click lands on the row under the pointer.
    const pose = aperture(panel, false, up, parseFloat(panel.style.transformOrigin))
    const reveal = panel.animate([pose(enter ? 0 : 1), pose(enter ? 1 : 0)],
      { ...timing, easing: enter ? contactCurve : seatCurve })
    reveal.id = 'vq-menu-travel'
    return [reveal]
  }
  const button = trigger.getBoundingClientRect()
  const source = pair.hasAttribute('data-split') ? button : pair.getBoundingClientRect()
  const dest = measure(panel)
  if (!dest.width || !dest.height || !source.width || !source.height) return []
  const radius = parseFloat(getComputedStyle(panel).borderTopLeftRadius)
  const rich = document.documentElement.dataset.tier === 'L2' && panel.hasAttribute('data-frost')
  const outline = panel.animate(mobileFrames(source,button,dest,radius,enter,up),timing)
  const ink = menu.animate(inkFrames(enter,rich),timing)
  // Bring back the original glyphs while the last trace of the droplet
  // is still visible. Only lend the ellipsis when the buttons are apart.
  const sourceNodes = pair.hasAttribute('data-split') ? pair.querySelectorAll('[data-union-end]') : [pair]
  const handoff = enter ? [{ opacity:1 }, { offset:.13, opacity:0 }, { opacity:0 }] :
    [{ opacity:0 }, { offset:.81, opacity:0 }, { opacity:1 }]
  return [outline,ink,...Array.from(sourceNodes,node => node.animate(handoff,timing))]
}

/** A single live panel owns the transition in both directions. Reversing
 * an incomplete opening must not create a second hit target or a snapshot. */
export function pairMotion(pair: HTMLElement, trigger: HTMLElement, panel: HTMLElement,
  menu: HTMLElement, signal: AbortSignal) {
  let running: Animation[] = []
  let hide: (()=>void) | undefined
  const prefs = interruption(() => finish(), motionAllowed)
  function finish() {
    const previous = running
    running = []
    prefs.disconnect()
    for (const item of previous) item.cancel()
    delete panel.dataset.landing
    const end = hide
    hide = undefined
    if (end || signal.aborted) pair.removeAttribute('data-menu-origin')
    end?.()
  }
  function run(enter: boolean, end?: () => void) {
    hide = end
    const touch = !panel.hasAttribute('data-desktop')
    pair.toggleAttribute('data-menu-origin', touch)
    if (signal.aborted || !panel.animate || !motionAllowed()) return finish()
    if (running.length) {
      const start = (panel.dataset.landing === 'in') !== enter
      if (start && Number(running[0]!.currentTime) < 1) return finish()
      for (const item of running) item.reverse()
      return
    }
    panel.dataset.landing = enter ? 'in' : 'out'
    running = transfers(pair,trigger,panel,menu,enter)
    const main = running[0]
    if (!main) return finish()
    const done = () => { if (running[0] === main) finish() }
    void main.finished.then(done,done)
    prefs.start()
  }
  signal.addEventListener('abort',finish,{once:true})
  return { run, finish }
}
