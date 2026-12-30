import { union as msFor, contactCurve, seatCurve } from '../../tokens/timing.js'
import { aperture } from './nav-menu-desktop.js'
import { interruption, glassAllowed as motionAllowed } from '../../dom/preferences.js'
import { handoff, mobileFrames } from './nav-menu-mobile.js'

// The menu already follows the glass transform. A second zoom on the
// command list makes the labels slide across their rows as the lip settles.
function inkFrames(entering: boolean): Keyframe[] {
  const clear = { opacity: 1, pointerEvents: 'auto' }
  const hidden = { opacity: 0, pointerEvents: 'none' }
  // The surface clips its own rows. Wait until the bead has unfolded
  // before showing labels and take them away before it narrows again.
  return entering ? [hidden, { ...hidden, offset:.36, easing:seatCurve },
    { ...clear, offset:.62 }, clear] :
    [clear, { ...clear, offset:.1 }, { ...hidden, offset:.31 }, hidden]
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
  const outline = panel.animate(mobileFrames(source,button,dest,radius,enter,up),timing)
  const ink = menu.animate(inkFrames(enter),timing)
  // Bring back the original glyphs while the last trace of the droplet
  // is still visible. Only lend the ellipsis when the buttons are apart.
  const sourceNodes = pair.hasAttribute('data-split') ? pair.querySelectorAll('[data-union-end]') : [pair]
  return [outline,ink,...Array.from(sourceNodes,node => node.animate(handoff(enter,enter ? 1 : 0,1),timing))]
}

/** A single live panel owns the transition in both directions. Reversing
 * an incomplete opening must not create a second hit target or a snapshot. */
export function pairMotion(pair: HTMLElement, trigger: HTMLElement, panel: HTMLElement,
  menu: HTMLElement, signal: AbortSignal) {
  let running: Animation[] = []
  let hide: (()=>void) | undefined
  const prefs = interruption(() => { finish(); if (!panel.hidden) origin() }, motionAllowed)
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
  function origin() {
    const animate = !signal.aborted && typeof panel.animate === 'function' && motionAllowed()
    // The joined plate lies under the menu even without motion. A split
    // button only needs to disappear when it lends its glass.
    const borrow = !panel.hasAttribute('data-desktop') && (animate || !pair.hasAttribute('data-split'))
    pair.toggleAttribute('data-menu-origin', borrow)
    return animate
  }
  function run(enter: boolean, end?: () => void) {
    hide = end
    if (!origin()) return finish()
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
  return { run, finish, origin }
}
