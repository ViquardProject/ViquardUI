import { lensEvent, readRail, type Thumb } from './rail.js'
import { requestFrame, cancelFrame } from './scheduler.js'
import { glassAllowed, watchPreferences } from './preferences.js'
import { opticsLimits } from '../tokens/budget.js'
import { rail } from '../tokens/geometry.js'
import type { Geometry, Limits, Source } from '../core/optics.js'

interface Frame extends Geometry { element: HTMLElement }
interface Renderer {
  draw(frame: Geometry, source: Source): void
  colors(ink: number, bg: number, on: number, off: number): void
  hide(): void
  release(): void
}
type Open<T extends Renderer> = (canvas: HTMLCanvasElement, limits: Limits, loss: () => void) => T

function rgb(value: number[]) {
  return (value[0]! << 16) | (value[1]! << 8) | value[2]!
}

// Observe just the active control's ancestry. A stopped finger can stay on
// the same frame through a palette change without a polling loop.
function palette(renderer: Renderer, invalidate: () => void, signal: AbortSignal) {
  let dirty = true, valid = false
  const observer = new MutationObserver(() => { dirty = true; invalidate() })
  signal.addEventListener('abort', () => observer.disconnect(), { once: true })
  return {
    bind(thumb?: HTMLElement) {
      dirty = true
      observer.disconnect()
      for (let node = thumb?.closest('[data-adjust]'); node; node = node.parentElement) {
        observer.observe(node, { attributes: true })
      }
    },
    update(thumb: HTMLElement) {
      if (!dirty) return valid
      dirty = false
      const color = readRail(thumb.querySelector('.vq-adjust-bend')!)
      valid = !!color
      if (color) {
        const ink = rgb(color.on)
        renderer.colors(ink, rgb(color.paper), ink, rgb(color.off))
      } else renderer.hide()
      return valid
    }
  }
}

function track(t: Thumb): Frame {
  const toggle = t.kind === 'switch'
  const path = t.element.closest<HTMLElement>('.vq-adjust-path')
  if (!path) throw new Error('Track lost')
  const width = t.element.offsetWidth, height = t.element.offsetHeight
  return {
    element: t.element, width, height, mode: toggle ? 2 : 1, lift: t.lift,
    direction: t.reversed ? -1 : 1, fill: t.fill,
    left: 0, right: path.offsetWidth, light: -.58
  }
}

function bindControls(signal: AbortSignal, renderer: Renderer, draw: (frame?: Frame) => void) {
  let frame: Frame | undefined
  let width = 0, rtl = false, previous = 0
  let pending = 0
  const colors = palette(renderer, schedule, signal)
  function schedule() {
    if (!pending) pending = requestFrame(paint)
  }
  function paint() {
    pending = 0
    if (!frame?.element.isConnected || !glassAllowed() || document.documentElement.dataset.tier !== 'L2') frame = undefined
    if (!frame) colors.bind()
    else if (!colors.update(frame.element)) return
    draw(frame)
  }
  document.addEventListener(lensEvent, event => {
    const t = (event as CustomEvent<Thumb>).detail
    if (event.target !== t?.element || !(t?.element instanceof HTMLElement)) return
    if (!t.active) {
      if (frame?.element !== t.element) return
      frame = undefined
    } else {
      if (frame?.element !== t.element) {
        // A returning spring keeps its CSS projection. Its late ticks must
        // never move the shared WebGL canvas off the newly held thumb.
        if (frame && !t.claim) return
        frame = track(t)
        colors.bind(t.element)
        width = frame.right
        rtl = getComputedStyle(t.element).direction === 'rtl'
        previous = t.value
      }
      const fraction = rtl ? 1 - t.value : t.value
      const margin = frame.mode === 2 ? rail.switchCap : rail.cap
      frame.lift = t.lift
      frame.focus = t.focus
      frame.scaleX = t.scaleX
      frame.scaleY = t.scaleY
      frame.thin = t.thin
      frame.tip = t.tip
      frame.fill = t.kind === 'switch' ? t.fill : Math.max(0, t.fill + t.tip + (t.reversed ? -t.shift : t.shift))
      frame.left = -fraction * width - margin - t.shift
      frame.right = (1 - fraction) * width + margin - t.shift
      if (previous !== t.value) frame.light = (previous > t.value) !== rtl ? .64 : -.64
      previous = t.value
    }
    // Draw the optical layer on the same tick as its shell.
    if (frame?.element === t.element) {
      cancelFrame(pending)
      paint()
    } else schedule()
  }, { signal })
  watchPreferences(() => { if (frame) schedule() },signal)
  signal.addEventListener('abort', () => cancelFrame(pending), { once: true })
  return () => !!frame
}

const occupied = new WeakSet<Document>()
const unit = { u:0, v:0, du:1, dv:1 }

/** Inject the optional renderer only when L2 is requested. The host owns theme and fallback. */
export function bindOptics<T extends Renderer>(open: Open<T>, signal: AbortSignal,
  failure: () => void, restore?: () => void) {
  if (signal.aborted || occupied.has(document) || document.documentElement.dataset.tier !== 'L2' ||
    !glassAllowed()) return
  const canvas = document.createElement('canvas')
  const scope = new AbortController()
  let renderer: T | undefined
  function release() {
    if (scope.signal.aborted) return
    scope.abort()
    signal.removeEventListener('abort',release)
    occupied.delete(document)
    renderer?.release()
    canvas.remove()
  }
  function fail() {
    if (scope.signal.aborted) return
    release()
    failure()
  }
  function draw(frame: Frame, source = unit) {
    if (!renderer || scope.signal.aborted || !frame.element.isConnected || document.hidden) return
    try {
      if (canvas.parentElement !== frame.element) frame.element.append(canvas)
      renderer.draw(frame,source)
    } catch { fail() }
  }
  occupied.add(document)
  try {
    renderer = open(canvas, opticsLimits, fail)
    if (scope.signal.aborted) { renderer.release(); return }
    if (signal.aborted) { release(); return }
    signal.addEventListener('abort',release,{once:true})
    const held = bindControls(scope.signal,renderer,frame => {
      if (frame) draw(frame)
      else if (restore) restore()
      else renderer?.hide()
    })
    watchPreferences(() => {
      if (document.documentElement.dataset.tier !== 'L2') release()
      else if (document.hidden) renderer?.hide()
      else if (!glassAllowed()) release()
      else if (!held()) restore?.()
    },scope.signal)
    return { renderer, held, draw, release }
  } catch { fail(); return }
}
