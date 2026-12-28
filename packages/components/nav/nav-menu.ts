import { revealCurve, menu as msFor } from '../../tokens/timing.js'
import { interruption } from '../../dom/preferences.js'
import { controlMotion as motion } from '../../tokens/index.js'
import { menuColumns } from './nav-menu-columns.js'
import { desktopMenu, menuTrail, motionAllowed as enabled } from './nav-menu-trail.js'

export interface MenuPoint {
  readonly x: number
  readonly y: number
}

export type Box = Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>

function source(trigger: HTMLElement, at?: MenuPoint): Box {
  if (at) return { left: at.x - 12, top: at.y - 12, width: 24, height: 24 }
  return trigger.getBoundingClientRect()
}

// The small unstyled consumer uses the system fade. The enhanced
// stylesheet and prepareOptics install the full deformation together.
type Curve = (start:Box,end:Box,compact:boolean,panel:HTMLElement)=>Keyframe[]
export const menuCurves: {open:Curve, dismiss:Curve, read:(node:HTMLElement)=>DOMRect} = {
  read: node => node.getBoundingClientRect(),
  open: () => [{opacity:0},{opacity:1}],
  dismiss: () => [{opacity:1},{opacity:0}]
}

function opening(panel: HTMLElement, trigger: HTMLElement, play: (box: Box, frames: Keyframe[], ms: number) => void,
  before: Box | undefined, direction: number, at?: MenuPoint) {
  const end = panel.getBoundingClientRect()
  if (!end.width || !end.height) return
  if (!direction && panel.hasAttribute('data-fine')) return desktopMenu.enter(panel)
  const start = before || source(trigger, at)
  const contract = !before && !at && trigger.classList.contains('vq-menu-source')
  panel.dataset.flow = !direction ? 'open' : direction > 0 ? 'forward' : 'back'
  panel.toggleAttribute('data-contract', contract)
  play(end, menuCurves.open(start, end, contract, panel), contract ? motion.present.ms + motion.select.ms : motion.morph.ms)
}

function outline(panel: HTMLElement, box: Box) {
  const shell = document.createElement('span')
  shell.className = 'vq-menu-outline'
  shell.setAttribute('aria-hidden', 'true')
  shell.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`
  panel.append(shell)
  return shell
}

function recover(trigger: HTMLElement) {
  return trigger.animate([
    { opacity: 0 }, { opacity: 0, offset: .52 },
    { opacity: .88, offset: .756, easing: revealCurve },
    { opacity: 1 },
  ], msFor.touchExit)
}

export function menuMotion(trigger: HTMLElement, panel: HTMLElement, signal: AbortSignal) {
  const trail = menuTrail(signal)
  const columns = menuColumns(trigger, panel, signal, trail)
  let shell: HTMLElement | undefined
  let active: Animation | undefined
  let release: Animation | undefined
  const prefs = interruption(() => stop(), enabled)
  function stop() {
    prefs.disconnect()
    if (active) active.cancel()
    if (release) release.cancel()
    active = undefined
    if (shell) shell.remove()
    shell = undefined
    delete panel.dataset.flow
    delete panel.dataset.contract
  }
  signal.addEventListener('abort', stop, { once: true })
  const current = () => shell && shell.isConnected ? menuCurves.read(shell) : panel.hidden ? undefined : menuCurves.read(panel)
  const observe = () => prefs.start()
  function play(box: Box, frames: Keyframe[], duration: number) {
    shell = outline(panel, box)
    const anim = shell.animate(frames, { duration })
    active = anim
    anim.onfinish = anim.oncancel = () => { if (active === anim) stop() }
    observe()
  }
  function reveal(before: Box | undefined, direction: number, at?: MenuPoint) {
    stop()
    if (!panel.animate || signal.aborted || !enabled()) return
    opening(panel, trigger, play, before, direction, at)
  }
  function dismiss(point?: MenuPoint) {
    const start = current()
    if (start && start.width && enabled(true) && !signal.aborted) {
      const compact = enabled() && !point && !panel.hasAttribute('data-fine') && trigger.classList.contains('vq-menu-source')
      const frames = menuCurves.dismiss(start, source(trigger, point), compact, panel)
      const ghost = trail.leave(panel, compact ? 'touch' : 'desktop', frames, compact ? msFor.touchExit : msFor.exit, start)
      columns.dismiss()
      stop()
      if (!ghost) return
      shell = ghost
      const finish = () => { if (shell === ghost) stop() }
      const leaving = ghost.getAnimations && ghost.getAnimations()[0]
      if (leaving) void leaving.finished.then(finish, finish)
      if (compact) release = recover(trigger)
      observe()
    } else {
      columns.dismiss(false)
      stop()
    }
  }
  return { current, reveal, dismiss, stop, columns, trail }
}
