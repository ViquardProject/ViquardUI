import { Pressure, framePeriod } from '../core/quality.js'
import { pressureLimits, scriptShare } from '../tokens/budget.js'
import { requestFrame, cancelFrame, observeFrames } from './scheduler.js'

// Local renderers consult this flag on their next draw. The first warning
// should not invalidate inherited styles or recreate an active control.
const constrained = new Set<AbortSignal>()
export function limitDetail() {
  return constrained.size > 0
}

function respond(signal: AbortSignal, action: ReturnType<Pressure['sample']>, drop: (base: boolean) => void) {
  if (action === 'base' || (action === 'lower' && constrained.has(signal))) {
    constrained.delete(signal)
    drop(action === 'base')
  } else if (action === 'lower') constrained.add(signal)
}

/** Measure active work only. Input frames include compositor pressure.
 * For an autonomous spring, attribute a gap only if our preceding frame
 * also exceeded the script budget. An unrelated pause must not end a hold. */
function measurement(signal: AbortSignal, drop: (base: boolean) => void) {
  const pressure = new Pressure(pressureLimits)
  const cadence = estimateCadence()
  let previous = 0, cost = 0, lastStart = 0
  let lastInput = false, coarse = true
  function reset() {
    previous = cost = 0
    lastInput = false
    pressure.reset()
  }
  function sample(now: number, active: boolean, workMs: number, started: number) {
    const start = Math.max(now, started)
    const ms = now - previous
    // Firefox can quantize performance.now() to whole ms even when the
    // rAF clock reports 8.30ms. One clock tick cannot prove a JS overrun.
    if (previous && ms > 0) {
      const period = cadence.sample(ms)
      // A scroll marker followed by its empty tail isn't a pair of
      // rendered input frames, even if opening a dialog delayed the tail.
      // A delayed callback can be followed by an on-time draw. Charge
      // autonomous work only for the gap shared by both timelines.
      // Continuous input retains the entire compositor interval.
      const span = active ? ms : Math.min(ms, start - lastStart)
      // Compare the script share to the same interval being attributed.
      // A 2 ms draw at 120 Hz cannot explain a 25 ms dispatch gap. Cap the
      // window so longer pauses never dilute an actual emergency overrun.
      const windowMs = Math.min(span,period * pressureLimits.emergencyPeriods)
      const overrun = cost > windowMs * scriptShare && (!coarse || cost > 1)
      const timed = active === lastInput && (active || overrun)
      if (span > 0 && (timed || span <= period * pressureLimits.lateRatio)) {
        respond(signal,pressure.sample(span,period),drop)
      }
    }
    coarse &&= Number.isInteger(started) && Number.isInteger(workMs)
    lastInput = active
    // A cold rAF timestamp may predate the pointer event that requested it.
    // Keep the time spent drawing, exclude time before the first callback.
    previous = previous ? now : start
    lastStart = start
    cost = workMs
  }
  return { sample, reset, clear() { cadence.reset(); reset() } }
}

export function monitor(signal: AbortSignal, drop: (base: boolean) => void) {
  if (signal.aborted) return
  const frames = measurement(signal,drop)
  let input = 0, tail = 0, resizing = 0, tier = document.documentElement.dataset.tier
  const enabled = () => !resizing && document.documentElement.dataset.tier !== 'L0' && !document.hidden
  observeFrames((now,consecutive,workMs,started) => {
    const active = !!input
    input = 0
    const grade = document.documentElement.dataset.tier
    const starting = tier !== grade || !enabled()
    // Frame observers run after the draw queue. Clearing this in the
    // marker itself would attribute the resize layout to the next spring.
    resizing = 0
    tier = grade
    if (starting || !consecutive) frames.reset()
    // A tier's first frame includes cold setup, not a steady-state interval.
    if (starting) { constrained.delete(signal); return }
    frames.sample(now,active,workMs,started)
  }, signal)
  function request() {
    if (!enabled() || input) return
    // Keep one marker for the next input. An isolated event cannot join
    // the pressure window of a later gesture across an idle gap.
    input = requestFrame(() => { tail = requestFrame(() => { tail = 0 }) })
  }
  listenForInput(signal,request,frames.reset)
  function clear() {
    cancelFrame(tail)
    cancelFrame(input)
    cancelFrame(resizing)
    resizing = tail = input = 0
    constrained.delete(signal)
    frames.clear()
  }
  document.addEventListener('visibilitychange', clear, { signal })
  window.addEventListener('resize', () => {
    clear()
    if (enabled()) resizing = requestFrame(() => {})
  }, { signal })
  signal.addEventListener('abort', clear, { once: true })
}

function listenForInput(signal: AbortSignal, request: () => void, reset: () => void) {
  const options = { signal, passive: true, capture: true }
  document.addEventListener('pointerdown', reset, options)
  // Keyboard, assistive and scripted activations have no pointerdown.
  // Their focus scroll must not extend an earlier navigation's frame.
  document.addEventListener('click', e => { if (!e.detail) reset() }, options)
  document.addEventListener('pointermove', e => { if (e.buttons) request() }, options)
  document.addEventListener('scroll', request, options)
}

function estimateCadence() {
  const samples: number[] = []
  let period = framePeriod(samples)
  return {
    sample(ms: number) {
      samples.push(ms)
      if (samples.length === pressureLimits.windowFrames) {
        period = Math.min(period, framePeriod(samples))
        samples.length = 0
      }
      return period
    },
    reset() {
      samples.length = 0
      period = framePeriod(samples)
    }
  }
}
