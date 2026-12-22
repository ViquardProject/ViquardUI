// Match rAF cancellation and re-entrancy semantics. A newly scheduled job belongs to the next frame.
const pending = new Map<number, FrameRequestCallback>()
let sequence = 0, frame = 0
type Observer = (now: number, consecutive: boolean, workMs: number, started: number) => void
const observers = new Set<Observer>()
let continued = false
export function observeFrames(measure: Observer, signal: AbortSignal) {
  if (signal.aborted) return
  observers.add(measure)
  signal.addEventListener('abort', () => observers.delete(measure), {once:true})
}
function flush(now: number) {
  frame = 0
  const start = observers.size ? performance.now() : 0
  const last = sequence
  const consecutive = continued
  continued = false
  for (const [id, draw] of pending) {
    if (id > last) break
    pending.delete(id)
    try { draw(now) } catch (error) { queueMicrotask(() => { throw error }) }
  }
  continued = pending.size > 0
  if (observers.size) {
    const cost = performance.now() - start
    for (const measure of observers) measure(now, consecutive, cost, start)
  }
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
