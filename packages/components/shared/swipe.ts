import { dropMode, filteredSpeed } from '../../core/adjust-motion.js'

// Integrate pointer travel before a paint can discard intermediate points.
// A reversal contributes its full path, with the outgoing direction setting
// the sign of the impulse. Only the final point controls position and value.
export function swipeShape() {
  const wave = dropMode()
  let x = 0, distance = 0, last = 0, pressure = 0, strain = 0, velocity = 0
  function add({clientX}: PointerEvent) {
    const dx = clientX - x
    if (dx) distance = Math.sign(dx) * (Math.abs(distance) + Math.abs(dx))
    x = clientX
  }
  function sample(event: PointerEvent, tracking = true) {
    if (!tracking || event.type === 'pointerdown') {
      x = event.clientX
      distance = 0
    } else {
      event.getCoalescedEvents?.().forEach(add)
      add(event)
    }
  }
  function reset() {
    last = distance = pressure = strain = velocity = 0
    return wave.reset()
  }
  function tick(now: number, travel = 0) {
    let dt = now - last
    if (dt > 250) {
      wave.reset()
      pressure = velocity = 0
    }
    // A stationary hold has no running frame. Start with one interval
    // when a new stroke wakes it, without charging it for the idle time.
    if (dt > 64 && distance) dt = 16
    if (dt > 0) {
      last = now
      const speed = distance / Math.max(6,dt)
      velocity = filteredSpeed(velocity, distance, dt)
      distance = 0
      // Fast loading follows each stroke. The slower free surface keeps
      // its momentum through braking. Fine tracking barely loads either.
      const drive = speed * Math.min(1.36, .13 + speed * speed)
      pressure += (Math.tanh(drive) ** 2 - pressure) * -Math.expm1(-dt / 19)
      if (pressure < .001) pressure = 0
      strain = wave.tick(drive || travel, dt)
    }
    return .56 * pressure + .55 * strain
  }
  return { sample, tick, reset, speed: () => velocity, busy: () => !!(distance || pressure || wave.busy()) }
}
