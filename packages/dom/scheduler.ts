// Match rAF cancellation and re-entrancy semantics. A newly scheduled job belongs to the next frame.
const pending = new Map<number, FrameRequestCallback>()
let sequence = 0, frame = 0
type Observer = (now: number, consecutive: boolean, workMs: number, started: number, continuedMs: number) => void
const observers = new Set<Observer>()
let continued = false
let profile: ReturnType<typeof profiler> | undefined

// Consumers without a pressure monitor need neither timing nor its state.
function profiler() {
  let start = 0, stamp = 0, elapsed = 0, split = false
  return {
    begin() {
      start = stamp = performance.now()
      split = pending.size > 1
      elapsed = 0
    },
    // A one-off observer can share a flush with an unrelated spring.
    // Split mixed queues only. A single draw needs no extra clock reads.
    drawn(before: number) {
      if (!split) return
      const end = performance.now()
      if (sequence > before) elapsed += end - stamp
      stamp = end
    },
    end(now: number, consecutive: boolean) {
      const cost = (split ? stamp : performance.now()) - start
      for (const measure of observers) measure(now, consecutive, cost, start, split ? elapsed : cost)
    }
  }
}

export function observeFrames(measure: Observer, signal: AbortSignal) {
  if (signal.aborted) return
  profile ??= profiler()
  observers.add(measure)
  signal.addEventListener('abort', () => {
    observers.delete(measure)
    if (!observers.size) profile = undefined
  }, {once:true})
}
function flush(now: number) {
  frame = 0
  const timer = profile
  timer?.begin()
  const last = sequence
  const consecutive = continued
  continued = false
  for (const [id, draw] of pending) {
    if (id > last) break
    pending.delete(id)
    const before = sequence
    try { draw(now) } catch (error) { queueMicrotask(() => { throw error }) }
    timer?.drawn(before)
  }
  continued = pending.size > 0
  timer?.end(now, consecutive)
}
export function requestFrame(draw: FrameRequestCallback) {
  pending.set(++sequence, draw)
  if (!frame) frame = requestAnimationFrame(flush)
  return sequence
}
export function cancelFrame(id: number) {
  if (pending.delete(id) && !pending.size && frame) {
    continued = false
    cancelAnimationFrame(frame)
    frame = 0
  }
}
