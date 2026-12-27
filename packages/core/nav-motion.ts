import { spring } from './adjust-motion.js'
import type { edgePull } from './elastic.js'
import { motion, wideRail } from '../tokens/index.js'

export interface State {
  x: number
  v: number
  goal: number
  lift: number
  rise: number
  down: boolean
  dragWidth: number
  stretch: number
  rate: number
  lastSlot: number
  dock: boolean
  destination?: number
  sweep?: number
}

// 保留弹簧内部的连续位置和速度。两端的装饰越程平滑限制在槽宽的 4% 以内。
export function position(state: State) {
  const limit = Math.max(0, Math.min(state.lastSlot, state.x))
  const extra = state.x - limit
  return limit + extra / (1 + Math.abs(extra) * 25)
}

type Edge = ReturnType<typeof edgePull>
export type Pose = Pick<State, 'x' | 'lift' | 'rise' | 'stretch' | 'rate'>

function edgeStretch(state: State, edge: Edge) {
  return edge.strain() * (state.dock ? .66 : 1)
}

export function lensPose(state: State, edge: Edge, pitch: number, now: number): Pose {
  const x = position(state) + edge.tick(now) / pitch
  const lift = Math.max(0, Math.min(1, state.lift))
  const strain = state.stretch + edgeStretch(state, edge)
  const stretch = Math.max(state.dock ? -1 : -.3, Math.min(1, strain))
  return { x, lift, stretch, rise: state.rise, rate: state.rate }
}

// The edge can already be pulling while the main spring is still inside
// the rail. Transfer any strain that no longer belongs to the edge to the
// shape spring. Only the translation stops under the new finger.
export function catchPose(state: State, pose: Pose, edge: Edge, pitch: number) {
  state.x = state.goal
  state.v = 0
  edge.hold((pose.x - state.x) * pitch, Math.min(16, pitch * .2))
  state.lift = pose.lift
  state.rise = pose.rise
  state.stretch = pose.stretch - edgeStretch(state, edge)
  state.rate = pose.rate
}

const sweepSpeed = 14

function rememberSweep(state: State, goal: number) {
  const distance = Math.abs(goal - state.x)
  // Retargeting can leave less than a slot to go while the lens is
  // still sweeping at full speed. Keep the previous profile only to
  // the extent supported by the incoming speed. A grab tracks speed
  // directly and has no fixed trip length to carry over.
  const speed = Math.abs(state.v) / sweepSpeed
  const carry = state.dragWidth ? speed : Math.min(state.sweep ?? 0, speed)
  state.destination = goal
  state.sweep = Math.max((distance - 1) / 2, carry)
}

export function releaseSpeed(state: State, goal: number) {
  // A flick should keep its narrow profile through braking. Using only
  // the distance left to snap would turn its last few pixels into a tap.
  if (state.dock) rememberSweep(state, goal)
  const toward = Math.sign(state.v) * (goal - state.x)
  const limit = 4 + Math.max(0, toward) * 18
  state.v = Math.max(-limit, Math.min(limit, state.v))
}

// In short trips the lens widens first. A fast sweep has a taller profile.
// Remember the flight distance so braking doesn't start another expansion.
function deformation(state: State, speed: number) {
  if (!state.dock) return speed / Math.hypot(speed, 5)
  const sweep = state.dragWidth ? speed / sweepSpeed : state.sweep ?? 0
  const shape = 1 - 1.56 * Math.max(0, Math.min(1, sweep))
  return shape * speed * speed / (speed * speed + 6.5)
}

function advance(state: State, dt: number) {
  const track = state.dock ? wideRail.dockTrack : wideRail.tabTrack
  const s = state.dragWidth ? track : state.dock ? wideRail.dockTravel : wideRail.tabTravel
  const pos = spring(state.x, state.v, state.goal, dt, s.omega, s.damping)
  state.x = pos.x
  state.v = pos.v

  // A tap lifts briefly in transit. Holding the lens has its own, higher
  // resting height. Ease out the last few pixels without a second lift.
  const speed = Math.abs(pos.v)
  const distance = Math.abs(state.goal - pos.x)
  const travel = Math.min(1, state.dock ? 4 * distance + speed / 2.6 : 2 * distance + speed / 12)
  const target = state.down ? 1 : .72 * travel * travel * (3 - 2 * travel)
  const l = target > state.lift ? wideRail.tabLift : wideRail.tabLower
  const lift = spring(state.lift, state.rise, target, dt, l.omega, l.damping)
  state.lift = lift.x
  state.rise = lift.v

  const d = state.dock ? wideRail.tabLift : wideRail.tabTrack
  const shape = spring(state.stretch, state.rate, deformation(state,speed), dt, d.omega, d.damping)
  state.stretch = shape.x
  state.rate = shape.v
}

export function step(state: State, dt: number): boolean {
  // Lift and deformation follow the moving spring. Sample it at bounded
  // intervals so a missed frame doesn't skip its peak or stretch the tail.
  if (dt >= 0 && dt < 1000) {
    if (dt && state.dock && !state.dragWidth && state.destination !== state.goal) rememberSweep(state, state.goal)
    const n = Math.ceil(dt / 8)
    for (let i = 0; i < n; i++) advance(state, dt / n)
    const moving = Math.abs(state.goal - state.x) > .001 || Math.abs(state.v) > .02
    const lifting = Math.abs(state.lift - Number(state.down)) > .002 || Math.abs(state.rise) > .02
    if (moving || lifting || Math.abs(state.stretch) > .002 || Math.abs(state.rate) > .02) return true
  }
  state.x = state.goal
  state.lift = Number(state.down)
  state.v = state.rise = state.stretch = state.rate = 0
  return false
}

// Preserve the compact rail timing on the original narrow layout.
export function compactStep(state: State, dt: number): boolean {
  const track = state.dock ? motion.dockTrack : motion.tabTrack
  const s = state.dragWidth ? track : state.dock ? motion.dockTravel : motion.tabTravel
  const pos = spring(state.x, state.v, state.goal, dt, s.omega, s.damping)
  state.x = pos.x
  state.v = pos.v
  const speed = Math.min(1, Math.abs(state.v) / 10)
  const distance = Math.abs(state.goal - state.x)
  const target = state.down ? 1 : Math.min(1, (state.dock ? 6 : 3.2) * distance + speed)
  const raise = state.dock ? motion.lift : motion.tabLift
  const l = target > state.lift ? raise : state.dock ? motion.sliderLower : motion.settle
  const lift = spring(state.lift, state.rise, target, dt, l.omega, l.damping)
  const room = Math.max(0, Math.min(state.x, state.lastSlot - state.x))
  const d = motion.deform
  const drive = state.dock ? Math.max(-1, speed * (2.3 - 5.8 * speed)) : speed * Math.min(1, 5 * room)
  const shape = spring(state.stretch, state.rate, drive, dt, d.omega, d.damping)
  state.lift = lift.x
  state.rise = lift.v
  state.stretch = shape.x
  state.rate = shape.v
  const moving = distance > .001 || Math.abs(state.v) > .02
  const lifting = Math.abs(state.lift - Number(state.down)) > .002 || Math.abs(state.rise) > .02
  if (moving || lifting || Math.abs(state.stretch) > .002 || Math.abs(state.rate) > .02) return true
  state.x = state.goal
  state.lift = Number(state.down)
  state.v = state.rise = state.stretch = state.rate = 0
  return false
}
