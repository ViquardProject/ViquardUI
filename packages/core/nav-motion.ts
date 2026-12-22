import { spring } from './adjust-motion.js'
import { motion } from '../tokens/index.js'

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
}

// 保留弹簧内部的连续位置和速度。两端的装饰越程平滑限制在槽宽的 4% 以内。
export function position(state: State) {
  const limit = Math.max(0, Math.min(state.lastSlot, state.x))
  const extra = state.x - limit
  return limit + extra / (1 + Math.abs(extra) * 25)
}

export function step(state: State, dt: number): boolean {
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

