import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { moveRows } from '../../dom/rows.js'

interface Preview {
  show: (position: number) => void
  cancel: () => void
  commit: (position: number) => void
}

// A settling row still has a translation when a new gesture lands. Project
// onto the committed slots but preserve the position the user actually grabbed.
export function rowPosition(row: HTMLElement, moving = true) {
  const box = row.getBoundingClientRect()
  const transform = moving ? getComputedStyle(row).transform : 'none'
  const offset = transform !== 'none' && typeof DOMMatrixReadOnly !== 'undefined'
    ? new DOMMatrixReadOnly(transform).m42 : 0
  return { height: box.height, center: box.top + box.height / 2 - offset, offset }
}

// Make room under the lifted row. Crossing one boundary moves one neighbour,
// including on reversal. The original DOM order is held until pointerup.
export function reorderGap(rows: HTMLElement[], from: number, height: number) {
  let edge = from
  function move(to: number) {
    const step = Math.sign(to - edge)
    while (edge !== to) {
      const returning = Math.sign(from - edge) === step
      const row = rows[returning ? edge : edge + step]!
      if (returning) row.style.removeProperty('--vq-row-shift')
      else row.style.setProperty('--vq-row-shift', -step * height + 'px')
      edge += step
    }
  }
  function end(action: () => void) {
    // Larger jumps exceed the FLIP window. Change the neighbours in one
    // layout, leaving the lifted row free to settle from its visible point.
    const batch = Math.abs(edge - from) >= 8
      ? edge < from ? rows.slice(edge,from) : rows.slice(from + 1,edge + 1) : []
    for (const row of batch) row.setAttribute('data-placing','')
    // A short drop measures all affected rows. Keep the preview intact
    // through that first measurement, including an unfinished reversal.
    // The mutation clears the offsets before measuring the new slots.
    if (batch.length) move(from)
    try { action() } finally {
      move(from)
      if (batch.length) void rows[from]!.offsetHeight
      for (const row of batch) row.removeAttribute('data-placing')
    }
  }
  return { move, end }
}

function edgeSpeed(point: number, box: DOMRect) {
  const band = Math.min(52, box.height / 4)
  if (band <= 0) return 0
  const bottom = Math.max(0, point - box.bottom + band)
  const top = Math.max(0, box.top + band - point)
  const proximity = Math.min(1,(bottom + top) / band)
  return Math.sign(bottom - top) * (96 + 660 * proximity * proximity)
}

// A sticky box with one row of room stays at the grip's screen position
// while the content scrolls under it. Keep the ordinary transform for
// other markup, uneven rows, or a pointer outside the edge bands.
export function pinGrip(view: HTMLElement, row: HTMLElement, grab: number, height: number,
  travel: (position: number) => number) {
  if (!row.matches('.vq-long-order > [data-scroll] > .vq-order > li') ||
      !CSS.supports('position','sticky') || view.clientHeight <= height) return
  const style = getComputedStyle(view)
  if (parseFloat(style.paddingTop) || parseFloat(style.paddingBottom)) return
  const room = view.clientHeight - height
  const inset = grab + view.clientTop
  let at: number | undefined
  let shift = 0
  function clear() {
    if (at === undefined) return
    at = undefined
    row.removeAttribute('data-vq-pinned')
    row.style.removeProperty('--vq-pin-top')
    row.style.removeProperty('--vq-pin-bottom')
  }
  return {
    clear,
    place(y: number | undefined, position: number) {
      if (y === undefined) return clear()
      shift = travel(position)
      if (at === y) return
      if (at === undefined) {
        row.style.removeProperty('--vq-row-shift')
        row.setAttribute('data-vq-pinned','')
      }
      at = y
      row.style.setProperty('--vq-pin-top', y - inset + 'px')
      row.style.setProperty('--vq-pin-bottom', room - y + inset + 'px')
    },
    release() {
      if (at === undefined) return
      clear()
      // Hand the same visible offset to the normal FLIP path before
      // removing the active state. No more sticky constraints at rest.
      row.style.setProperty('--vq-row-shift', shift + 'px')
      void row.offsetHeight
    }
  }
}

function step(view: HTMLElement, top: number, rate: number, last: number, now: number) {
  const dt = last ? Math.max(1,Math.min(40,now - last)) : 16
  view.scrollTop = top + rate * dt / 1000
  return view.scrollTop // Actual travel includes clamping and pixel rounding.
}

// Reflow higher in the document may move the scrollport without a scroll
// event. Measure only on size notifications while a grip is captured.
function scrollPort(view: HTMLElement, row: HTMLElement, redraw: () => void) {
  const initial = view.getBoundingClientRect()
  let box = initial
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    if (!row.isConnected || !row.hasAttribute('data-dragging')) return
    const next = view.getBoundingClientRect()
    if (!next.height || next.top === box.top) return
    box = next
    redraw()
  })
  observer?.observe(document.body)
  return {
    get box() { return box },
    get shift() { return initial.top - box.top },
    rebase() {
      const next = view.getBoundingClientRect()
      if (!next.height || next.bottom <= 0 || next.top >= innerHeight ||
          Math.abs(next.top - box.top) >= next.height) return false
      box = next
      return true
    },
    stop() { observer?.disconnect() }
  }
}

/** One clock for pointer samples and edge scrolling. A reversal replaces
 * the pending direction before scrollTop or the insertion slot is changed. */
export function edgeScroll(view: HTMLElement, row: HTMLElement, preview: Preview, pin: ReturnType<typeof pinGrip>) {
  const origin = view.scrollTop
  const port = scrollPort(view,row,() => draw(view.scrollTop,edgeSpeed(point,port.box)))
  let point = 0, frame = 0, last = 0
  const project = (top: number) => point + top - origin + port.shift
  function draw(top: number, rate: number) {
    const position = project(top)
    pin?.place(rate ? point - port.box.top : undefined,position)
    preview.show(position)
  }
  function advance(now: number) {
    frame = 0
    if (!row.isConnected || !view.contains(row)) return restore()
    const rate = edgeSpeed(point, port.box)
    const before = view.scrollTop
    const top = rate ? step(view,before,rate,last,now) : before
    draw(top,rate)
    last = top === before ? 0 : now
    if (top !== before) frame = requestFrame(advance)
  }
  function stop() {
    port.stop()
    if (frame) cancelFrame(frame)
    last = frame = 0
  }
  function show(position: number) {
    point = position
    if (!frame) frame = requestFrame(advance)
  }
  function restore() {
    stop()
    pin?.clear()
    preview.cancel()
    // The host may have replaced the list before lostpointercapture.
    if (view.contains(row)) view.scrollTop = origin
  }
  return {
    show, coalesced: true,
    rebase(position: number) {
      if (!port.rebase()) return false
      show(position)
      return true
    },
    cancel() {
      // Restoring the scroll offset synchronously must not send the held
      // row off-screen for the first frames of the return animation.
      if (row.isConnected && row.hasAttribute('data-dragging') &&
          (row.hasAttribute('data-vq-pinned') || view.scrollTop !== origin)) {
        moveRows([row], restore, row)
      } else restore()
    },
    commit(position: number) {
      stop()
      pin?.release()
      point = position
      preview.commit(project(view.scrollTop))
    }
  }
}
