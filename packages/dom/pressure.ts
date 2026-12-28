import { Pressure, framePeriod } from '../core/quality.js'
import { pressureLimits, scriptShare } from '../tokens/budget.js'
import { requestFrame, cancelFrame, observeFrames } from './scheduler.js'

// Local renderers consult this flag on their next draw. The first warning
// should not invalidate inherited styles or recreate an active control.
const constrained = new Set<AbortSignal>()
export function limitDetail() {
  return constrained.size > 0
}

export interface PressureFrame {
  input: boolean
  interval: number
  attributed: number
  work: number
  period: number
}
type Drop = (base: boolean, frame: PressureFrame) => void
type Detail = (limited: boolean, frame?: PressureFrame) => void

/** Measure active work only. Input frames include compositor pressure.
 * For an autonomous spring, attribute a gap only if our preceding frame
 * also exceeded the script budget. An unrelated pause must not end a hold. */
function measurement(signal: AbortSignal, drop: Drop, detail: Detail) {
  const pressure = new Pressure(pressureLimits)
  const cadence = estimateCadence()
  let previous = 0, cost = 0, lastStart = 0
  let lastInput = false, coarse = true
  function reset() {
    previous = cost = 0
    lastInput = false
    pressure.reset()
  }
  function sample(now: number, active: boolean, workMs: number, started: number, continuedMs: number) {
    const start = Math.max(now, started)
    const ms = now - previous
    // Firefox can quantize performance.now() to whole ms even when the
    // rAF clock reports 8.30ms. One clock tick cannot prove a JS overrun.
    if (previous && ms > 0) {
      const period = cadence.sample(ms)
      // A scroll marker followed by its empty tail isn't a pair of
      // rendered input frames, even if opening a dialog delayed the tail.
      // Intersect the rAF and callback intervals. Two equally late
      // callbacks can leave a long gap on both clocks with no overlap.
      // Never discount measured work or a continuous input interval.
      const span = active ? ms : Math.max(cost, now - lastStart)
      // Compute the script fraction over the *whole* attributed interval.
      // Capping the denominator at three periods inflated the share during
      // long compositor stalls. A draw that used a full frame on its own
      // always counts, even if dispatch of the next frame was very late.
      const overrun = cost >= period || (cost > span * scriptShare && (!coarse || cost > 1))
      const timed = active === lastInput && (active || overrun)
      if (span > 0 && (timed || span <= period * pressureLimits.lateRatio)) {
        const action = pressure.sample(span,period)
        if (action === 'base' || action === 'lower') {
          const frame = { input: active, interval: ms, attributed: span, work: cost, period }
          if (action === 'lower' && !constrained.has(signal)) detail(true,frame)
          else {
            detail(false)
            drop(action === 'base',frame)
          }
        }
      }
    }
    coarse &&= Number.isInteger(started) && Number.isInteger(workMs)
    lastInput = active
    // A cold rAF timestamp may predate the pointer event that requested it.
    // Keep the time spent drawing, exclude time before the first callback.
    previous = previous ? now : start
    lastStart = start
    // Preserve a whole frame spent drawing, even for a mixed queue.
    cost = active || workMs >= cadence.current() ? workMs : continuedMs
  }
  return { sample, reset, clear() { cadence.reset(); reset() } }
}

export function monitor(signal: AbortSignal, drop: Drop, onDetail?: Detail) {
  if (signal.aborted) return
  function detail(limited: boolean, frame?: PressureFrame) {
    if (limited === constrained.has(signal)) return
    if (limited) constrained.add(signal)
    else constrained.delete(signal)
    onDetail?.(limited,frame)
  }
  const frames = measurement(signal,drop,detail)
  let input = 0, tail = 0, resizing = 0, tier = document.documentElement.dataset.tier
  const enabled = () => !resizing && document.documentElement.dataset.tier !== 'L0' && !document.hidden
  observeFrames((now,consecutive,workMs,started,continuedMs) => {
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
    if (starting) { detail(false); return }
    frames.sample(now,active,workMs,started,continuedMs)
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
    detail(false)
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
  let port: EventTarget | null = null
  function begin() {
    port = null
    reset()
  }
  document.addEventListener('pointerdown', begin, options)
  // A click can replace a route and focus a different scrollport between
  // two spring ticks. Keep the activation separate from the press preview.
  document.addEventListener('click', begin, options)
  document.addEventListener('pointermove', e => {
    if (e.buttons) request()
  }, options)
  document.addEventListener('scroll', event => {
    // Moving the page to a player and then scrolling its track list are
    // independent gestures. A continuous scroll of either still counts.
    if (port !== event.target) reset()
    port = event.target
    request()
  }, options)
}

function estimateCadence() {
  const samples: number[] = []
  let period = framePeriod(samples)
  return {
    current: () => period,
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

/**
 * Keep the optical path and its owner stable across long frames. The host
 * can opt into tier changes separately. A reduced sampling budget applies
 * to the next lens, never halfway through the current pointer gesture.
 */
export function monitorOptics(signal: AbortSignal, hold: () => boolean, drop: (base: boolean) => void) {
  if (signal.aborted) return
  const root = document.documentElement
  let timer = 0
  const clear = () => {
    clearTimeout(timer)
    timer = 0
    delete root.dataset.opticsBudget
  }
  monitor(signal, base => {
    if (root.dataset.tier !== 'L2' || !hold()) {
      clear()
      drop(base)
      return
    }
    if (!timer) root.dataset.opticsBudget = 'balanced'
    clearTimeout(timer)
    timer = window.setTimeout(clear, 6000)
  })
  const changes = new MutationObserver(() => {
    if (root.dataset.tier !== 'L2') clear()
  })
  changes.observe(root, { attributeFilter: ['data-tier'] })
  signal.addEventListener('abort', () => { changes.disconnect(); clear() }, { once:true })
}
