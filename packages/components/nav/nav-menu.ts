import { menu as msFor } from '../../tokens/timing.js'
import { interruption } from '../../dom/preferences.js'
import { controlMotion as motion } from '../../tokens/index.js'
import { menuColumns } from './nav-menu-columns.js'
import { desktopMenu, menuTrail, motionAllowed as enabled } from './nav-menu-trail.js'

export interface MenuPoint {
  readonly x: number
  readonly y: number
}

export type Box = Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>

// The small unstyled consumer uses the system fade. The enhanced
// stylesheet and prepareOptics install the full deformation together.
interface Flight {
  frames: Keyframe[]
  ms: number
  handoff?: Animation
  inkMs?: number
}
type Curve = (trigger: HTMLElement, at: MenuPoint | undefined, box: Box, panel: HTMLElement, before?: Box) => Flight
export const menuCurves: { open: Curve, dismiss: Curve, read: (node: HTMLElement, trigger?: HTMLElement) => DOMRect } = {
  read: node => node.getBoundingClientRect(),
  open: () => ({ frames: [{opacity:0},{opacity:1}], ms: motion.fade.ms }),
  dismiss: () => ({ frames: [{opacity:1},{opacity:0}], ms: msFor.exit })
}

function outline(panel: HTMLElement, box: Box) {
  const shell = document.createElement('span')
  shell.className = 'vq-menu-outline'
  shell.setAttribute('aria-hidden', 'true')
  shell.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`
  panel.append(shell)
  return shell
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
    active?.cancel()
    release?.cancel()
    release = undefined
    active = undefined
    if (shell) shell.remove()
    shell = undefined
    delete panel.dataset.flow
    delete panel.dataset.contract
  }
  signal.addEventListener('abort', stop, { once: true })
  const current = () => shell && shell.isConnected ? menuCurves.read(shell, trigger) : panel.hidden ? undefined : menuCurves.read(panel)
  const observe = () => prefs.start()
  function reveal(before: Box | undefined, direction: number, at?: MenuPoint) {
    stop()
    if (!panel.animate || signal.aborted || !enabled()) return
    const end = panel.getBoundingClientRect()
    if (!end.width || !end.height) return
    if (!direction && panel.hasAttribute('data-fine')) return desktopMenu.enter(panel)
    panel.dataset.flow = !direction ? 'open' : direction > 0 ? 'forward' : 'back'
    const { frames, ms, handoff } = menuCurves.open(trigger, at, end, panel, before)
    release = handoff
    shell = outline(panel, end)
    const anim = shell.animate(frames, { duration: ms })
    active = anim
    anim.onfinish = anim.oncancel = () => { if (active === anim) stop() }
    observe()
  }
  function dismiss(point?: MenuPoint) {
    const start = current()
    if (start && start.width && start.height && enabled(true) && !signal.aborted) {
      const { frames, ms, inkMs, handoff } = menuCurves.dismiss(trigger, point, start, panel)
      const ghost = trail.leave(panel, inkMs ? 'touch' : 'desktop', frames, ms, start, inkMs)
      columns.dismiss()
      stop()
      if (!ghost) return handoff?.cancel()
      shell = ghost
      const finish = () => { if (shell === ghost) stop() }
      const leaving = ghost.getAnimations && ghost.getAnimations()[0]
      if (leaving) void leaving.finished.then(finish, finish)
      release = handoff
      observe()
    } else {
      columns.dismiss(false)
      stop()
    }
  }
  return { current, reveal, dismiss, stop, columns, trail }
}
