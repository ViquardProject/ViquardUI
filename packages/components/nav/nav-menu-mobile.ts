import { contactCurve, seatCurve } from '../../tokens/timing.js'
import type { Box } from './nav-menu.js'

const ease = 'cubic-bezier(.2,.64,.28,1)'

/** Scale the glass in its own local coordinates. The two radii compensate
 * for the unequal axes so that a 40pt source never turns into a square. */
export function pose(from: Box, to: Box, radius: number, offset: number, easing = 'linear'): Keyframe {
  const sx = from.width / to.width, sy = from.height / to.height
  const x = from.left - to.left + (from.width - to.width) / 2
  const y = from.top - to.top + (from.height - to.height) / 2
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

export function mobileFrames(source: Box, button: Box, dest: Box, radius: number, entering: boolean, up: boolean) {
  const sign = up ? -1 : 1
  const size = Math.min(button.height * 1.69, dest.width, dest.height)
  const bead = {
    left: button.left + (button.width - size) / 2,
    top: button.top + (button.height - size) / 2 + sign * size * .37,
    width: size, height: size,
  }
  // Keep the neck close to the actual control, including when the host is RTL.
  bead.left = Math.max(3,Math.min(innerWidth - size - 3,bead.left))
  const origin = (t:number, bezier?:string) => pose(source,dest,Math.min(source.width,source.height)/2,t,bezier)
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
    full(1),
  ]
}

// Only the controls whose glass was lent to the menu fade out. On return
// interpolate to the underlying opacity, which can be less than one.
export function handoff(enter: boolean, opacity: number, restore?: number): Keyframe[] {
  return enter ? [{ opacity }, { offset:.13, opacity:0 }, { opacity:0 }] :
    [{ opacity }, { offset:.81, opacity:0 }, restore === undefined ? {} : { opacity:restore }]
}
