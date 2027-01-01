// Match rAF cancellation and re-entrancy semantics. A newly scheduled job belongs to the next frame.
const pending = new Map<number, FrameRequestCallback>()
let sequence = 0, frame: number | undefined
let drawing = false, submit: ((timer: typeof profile) => void) | undefined
type Observer = (now: number, consecutive: boolean, workMs: number, started: number, continuedMs: number) => void
const observers = new Set<Observer>()
let continued = false
let profile: ReturnType<typeof profiler> | undefined

// Consumers without a pressure monitor need neither timing nor its state.
function profiler() {
  let start = 0, stamp = 0, elapsed = 0, split = false
  const requested = new Set<() => void>(), recurring = new Set<() => void>()
  function measure(continuing: boolean) {
    const end = performance.now()
    if (continuing) elapsed += end - stamp
    stamp = end
  }
  return {
    begin() {
      start = stamp = performance.now()
      split = pending.size > 1
      elapsed = 0
    },
    // A one-off observer can share a flush with an unrelated spring.
    // Split mixed queues only. A single draw needs no extra clock reads.
    queued(draw: () => void) { if (split) requested.add(draw) },
    drawn(before: number) {
      if (!split) return
      const again = sequence > before
      measure(again)
      if (!requested.size) return
      if (again) for (const draw of requested) recurring.add(draw)
      requested.clear()
    },
    committed(draw: () => void) { if (split) measure(recurring.delete(draw)) },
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
// Multiple springs can drive the same optical surface. Submit its final pose
// once, still inside the measured frame. Non-frame updates remain synchronous.
const commits = new Set<() => void>()
function present(timer: typeof profile) {
  submit = undefined
  for (const draw of commits) {
    try { draw() } catch (error) { queueMicrotask(() => { throw error }) }
    timer?.committed(draw)
  }
  commits.clear()
}
export function commitFrame(draw: () => void) {
  if (!drawing) return draw()
  commits.add(draw)
  profile?.queued(draw)
  submit = present
}

function flush(now: number) {
  frame = undefined
  const timer = profile
  timer?.begin()
  const last = sequence
  const consecutive = continued
  continued = false
  drawing = true
  for (const [id, draw] of pending) {
    if (id > last) break
    pending.delete(id)
    const before = sequence
    try { draw(now) } catch (error) { queueMicrotask(() => { throw error }) }
    timer?.drawn(before)
  }
  drawing = false
  submit?.(timer)
  continued = pending.size > 0
  timer?.end(now, consecutive)
}
export function requestFrame(draw: FrameRequestCallback) {
  pending.set(++sequence, draw)
  if (frame === undefined) frame = requestAnimationFrame(flush)
  return sequence
}
export function cancelFrame(id: number) {
  if (pending.delete(id) && !pending.size && frame !== undefined) {
    continued = false
    cancelAnimationFrame(frame)
    frame = undefined
  }
}

// A responsive layout may change the height of the box it just measured.
// Coalesce those writes outside the observer delivery cycle.
export function observeLayout(signal: AbortSignal, layout: () => void, ...targets: Element[]) {
  if (signal.aborted || typeof ResizeObserver === 'undefined') return
  let frame = 0
  const observer = new ResizeObserver(() => {
    if (!frame) frame = requestFrame(() => { frame = 0; layout() })
  })
  for (const target of targets) observer.observe(target)
  signal.addEventListener('abort', () => {
    observer.disconnect()
    cancelFrame(frame)
  }, { once:true })
}
