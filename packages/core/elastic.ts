import { spring, filteredSpeed } from './adjust-motion.js'
import { stretchMatrix } from './fusion.js'
import { clamp } from './geometry.js'

// Displacement in CSS pixels. The slope starts at gain, then falls to zero.
// Apply this once to a vector's length to avoid faster diagonal pulls.
export function rubber(distance: number, limit: number, gain = 1) {
  if (limit <= 0) return 0
  const d = distance * gain
  return d / (1 + Math.abs(d) / limit)
}

// An initially stationary control crosses home at ~138 ms. Interruptions
// can continue from any sample without restarting a fixed easing curve.
export const recoilMs = 550
export function recoil(x: number, v: number, target: number, dtMs: number) {
  return spring(x, v, target, dtMs, 18, .52)
}

export type Skin = { x: number, y: number, xx: number, xy: number, yy: number }
const resting: Skin = { x: 0, y: 0, xx: 1, xy: 0, yy: 1 }

// Filter actual, resisted travel. The pointer-up sample can duplicate the
// last move after a pause. Let its velocity decay without polling the hold.
export function momentum(last: number, from?: Skin, cap = 164) {
  let { x, y } = from || resting
  let vx = 0, vy = 0
  function track(next: Skin, now: number) {
    if (next.x === x && next.y === y) return
    const dt = Math.max(1,now-last)
    vx = clamp(filteredSpeed(vx,next.x-x,dt),-cap,cap)
    vy = clamp(filteredSpeed(vy,next.y-y,dt),-cap,cap)
    x = next.x
    y = next.y
    last = now
  }
  function lift(now: number) {
    const decay = Math.exp(-Math.max(0,now-last)/40)
    return {vx:vx*decay,vy:vy*decay}
  }
  return {track,lift}
}

// A single radial response in the ellipse defined by the available travel.
// Keep the transverse compression small on long, text-bearing surfaces.
export function grip(w: number, h: number, primary: boolean, origin?: Skin) {
  w = Math.max(w,1)
  h = Math.max(h,1)
  const compact = Math.min(1, h/w)
  const rise = primary ? .15 : .046 + .136*compact
  const reachX = Math.min(.34*w, .69*h, 32), reachY = Math.min(.35*h, 18)
  const base = origin || resting
  const { x, y } = base
  const ox = x/reachX, oy = y/reachY
  const room = 1 - ox*ox - oy*oy
  return (dx: number, dy: number, lift: number): Skin => {
    const ax = dx*.56, ay = dy*.56
    const u = ax/reachX, v = ay/reachY, d = Math.hypot(u,v)
    // Measure the remaining travel along this pull from the visible
    // position. Inverting the old resistance also restores the old drag
    // distance, making a quick reversal stick near a stretched edge.
    let limit = 1, free = 0
    if (origin && d) {
      const along = (ox*u + oy*v)/d
      // Moving toward home releases strain. Apply resistance only past
      // the point of closest approach, with matching slope on both sides.
      free = Math.min(d,Math.max(0,-along))
      limit = Math.sqrt(Math.max(0,room + along*along)) - along - free
    }
    const gain = d ? (free + rubber(d-free,limit))/d : 1
    const stretch = stretchMatrix(ax,ay,12,.041 + compact*.071)
    const scale = 1 + rise*lift
    const mix = origin ? Math.min(1, Math.hypot(dx,dy)/18) : 1
    const lerp = (from: number, to: number) => from + (to-from)*mix
    return {x:x + ax*gain, y:y + ay*gain, xx:lerp(base.xx,scale*stretch.xx),
      xy:lerp(base.xy,scale*stretch.xy*compact), yy:lerp(base.yy,scale*stretch.yy)}
  }
}

// Shape and lift are signed spring displacements. Reversing the travel
// through home compresses the stretched axis briefly instead of stretching twice.
export function releaseSkin(from: Skin, vx: number, vy: number, dt: number): Skin {
  const t = recoil(1,0,0,dt).x
  return { x:recoil(from.x,vx,0,dt).x, y:recoil(from.y,vy,0,dt).x,
    xx:1 + t*(from.xx-1), xy:t*from.xy, yy:1 + t*(from.yy-1) }
}

// The track always owns the clamped value. Only its lens gets this extra
// displacement. A zero distance tracks the finger back inside the rail,
// while releasing (undefined) hands the moving lens to the return spring.
export function edgePull() {
  let x = 0, v = 0, goal = 0, last = 0, started = -Infinity, axis = 0, free = false
  let caught = 0
  const busy = () => started !== -Infinity
  function tick(now: number, skip = false) {
    if (skip) {
      started = -Infinity
      x = goal = v = 0
    }
    if (!busy() || now <= last) return x
    const next = free ? recoil(x, v, 0, now - last) : spring(x, v, goal, now - last, 50, 1)
    x = next.x
    v = next.v
    if (!free && x * axis < 0) axis = -axis
    last = now
    if (now - started >= recoilMs || (Math.abs(x - goal) < .02 && Math.abs(v) < .4)) {
      started = -Infinity
      x = goal
      v = 0
    }
    return x
  }
  function set(distance: number | undefined, limit: number, now: number) {
    let target = distance ? rubber(distance, limit, .55) : 0
    if (caught && distance !== undefined) {
      // Retraction spends the captured displacement first. Resisting it
      // for a second time leaves the thumb behind a reversing finger.
      if (distance*caught<=0) hold(0,limit)
      else if (Math.abs(distance)<=Math.abs(caught)) return hold(distance,limit)
      else target = caught + rubber(distance-caught,limit-Math.abs(caught),.55)
    } else caught = 0
    if (goal === target && (!busy() || free === (distance === undefined))) return
    tick(now)
    // On a fast reversal the shell can still be on the previous side.
    // Swap the direction of stretch only as the shell crosses the origin.
    if (target) axis = Math.sign(x || target) / limit
    last = started = now
    goal = target
    free = distance === undefined
  }
  // Take the painted displacement, without advancing an old spring to
  // event time. A stationary finger must hold exactly this last frame.
  function hold(offset: number, limit: number) {
    x = goal = caught = offset
    v = 0
    free = false
    started = -Infinity
    axis = limit > 0 ? Math.sign(offset) / limit : 0
  }
  return { set, tick, hold, busy, strain: () => x * axis }
}
