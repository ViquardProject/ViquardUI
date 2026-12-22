import { menu as msFor } from '../../tokens/timing.js'
import { interruption, watchMotion } from '../../dom/preferences.js'
import { motion } from '../../tokens/index.js'
import { menuColumns } from './nav-menu-columns.js'
import { menuTrail, motionAllowed as enabled } from './nav-menu-trail.js'

export interface MenuPoint {
  readonly x: number
  readonly y: number
}

type Box = Pick<DOMRectReadOnly, 'left' | 'top' | 'width' | 'height'>

function source(trigger: HTMLElement, at?: MenuPoint): Box {
  if (at) return { left: at.x - 12, top: at.y - 12, width: 24, height: 24 }
  return trigger.getBoundingClientRect()
}

function pose(box: Box, dest: Box) {
  const x = box.left - dest.left + (box.width - dest.width) / 2
  const y = box.top - dest.top + (box.height - dest.height) / 2
  return `translate(${x}px,${y}px) scale(${box.width / dest.width},${box.height / dest.height})`
}

function entry(start: Box, end: Box, contract: boolean): Keyframe[] {
  const frames: Keyframe[] = [{ transform: pose(start, end), easing: 'cubic-bezier(.36,.04,.88,.69)' }]
  if (contract) {
    const width = Math.min(75, start.width)
    const height = Math.min(66, start.height * 1.22)
    const left = start.left + (start.width - width) / 2
    const sign = end.top >= start.top - 1 ? 1 : -1
    const top = start.top + (start.height - height) / 2 + sign * 12
    frames.push(
      { transform: pose({ left, top, width, height }, end), offset: .075 },
      { transform: 'translateY(' + 8 * sign + 'px) scale(.63, .99)', offset: .19, easing: 'ease-out' },
      { transform: 'translateY(' + 9 * sign + 'px) scale(.9, 1.055)', offset: .35, easing: 'ease-out' },
    )
  } else frames[0]!.easing = 'cubic-bezier(.18,.7,.36,1)'
  frames.push({ transform: 'scale(1.018, 1.015)', offset: .68, easing: 'ease-out' }, { transform: 'none' })
  return frames
}


function exitFrames(start: Box, end: Box, compact: boolean): Keyframe[] {
  if (!compact || !end.width || end.top + end.height < 0 || end.top >= innerHeight) {
    return [{ opacity: 1 }, { opacity: 1, offset: .08 }, { opacity: .86, offset: .22 },
      { opacity: .54, offset: .36 }, { opacity: .3, offset: .5 }, { opacity: .09, offset: .71 },
      { opacity: .03, offset: .88 }, { opacity: 0 }]
  }
  const bead = { left: end.left + (end.width - 104) / 2, top: end.top + 4, width: 104, height: 94 }
  const stem = { left: end.left + (end.width - 85) / 2, top: end.top - 3, width: 85, height: 76 }
  return [
    { transform: 'none', opacity: 1, easing: 'ease-in-out' },
    { transform: 'scale(.972)', opacity: .99, offset: .33, easing: 'ease-in' },
    { transform: 'scale(.94)', opacity: .99, offset: .409, easing: 'cubic-bezier(.54,.01,.32,1)' },
    { transform: pose(bead, start), opacity: .94, offset: .53, easing: 'ease-out' },
    { transform: pose(stem, start), opacity: .88, offset: .593, easing: 'cubic-bezier(.18,.52,.32,1)' },
    { transform: pose(end, start), opacity: .21, offset: .844, easing: 'ease-out' },
    { transform: pose(end, start), opacity: 0 },
  ]
}

function opening(panel: HTMLElement, trigger: HTMLElement, play: (box: Box, frames: Keyframe[], ms: number) => void,
  before: Box | undefined, direction: number, at?: MenuPoint) {
  const end = panel.getBoundingClientRect()
  if (!end.width || !end.height) return
  if (panel.hasAttribute('data-fine')) {
    watchMotion(panel.animate([{ opacity: 0 }, { opacity: 1 }],
      { duration: msFor.reveal, easing: 'cubic-bezier(.16,.75,.3,1)' }))
    return
  }
  const start = before || source(trigger, at)
  const contract = !before && !at && trigger.classList.contains('vq-menu-source')
  panel.dataset.flow = !direction ? 'open' : direction > 0 ? 'forward' : 'back'
  panel.toggleAttribute('data-contract', contract)
  play(end, entry(start, end, contract), contract ? motion.present.ms + motion.select.ms : motion.morph.ms)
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
    { opacity: .88, offset: .756, easing: 'ease-out' },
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
    active?.cancel()
    release?.cancel()
    active = undefined
    shell?.remove()
    shell = undefined
    delete panel.dataset.flow
    delete panel.dataset.contract
  }
  signal.addEventListener('abort', stop, { once: true })
  const current = () => shell?.isConnected ? shell.getBoundingClientRect() : panel.hidden ? undefined : panel.getBoundingClientRect()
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
    if (start?.width && enabled(true) && !signal.aborted) {
      const compact = enabled() && !point && !panel.hasAttribute('data-fine') && trigger.classList.contains('vq-menu-source')
      const frames = exitFrames(start, source(trigger, point), compact)
      const ghost = trail.leave(panel, compact ? 'touch' : 'desktop', frames, compact ? msFor.touchExit : msFor.exit, start)
      columns.dismiss()
      stop()
      if (!ghost) return
      shell = ghost
      const finish = () => { if (shell === ghost) stop() }
      void ghost.getAnimations?.()[0]?.finished.then(finish, finish)
      if (compact) release = recover(trigger)
      observe()
    } else {
      columns.dismiss(false)
      stop()
    }
  }
  return { current, reveal, dismiss, stop, columns, trail }
}
