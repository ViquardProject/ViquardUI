import { lensEvent, readRail, type Thumb } from './rail.js'
import { requestFrame, cancelFrame } from './scheduler.js'
import { glassAllowed, watchPreferences } from './preferences.js'
import { opticsLimits } from '../tokens/budget.js'
import { rail } from '../tokens/geometry.js'
import type { Geometry, Limits, Source } from '../core/optics.js'

interface Frame extends Geometry { element: HTMLElement }
// An opt-in, opaque artwork plane, expressed in unscaled rail coordinates.
// No DOM capture. The application owns the pixels and their registration.
export type Backing = (thumb: HTMLElement) => { image: HTMLCanvasElement, region: Source } | undefined
interface Renderer {
  backing?(image?: HTMLCanvasElement, region?: Source): void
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
function palette(renderer: Renderer, invalidate: () => void, signal: AbortSignal, backing?: Backing) {
  let dirty = true, valid = false
  let owner: HTMLElement | undefined
  const refresh = () => { dirty = true; invalidate() }
  const observer = new MutationObserver(refresh)
  // Panel repaints and decoded photos may arrive under a stationary thumb.
  if (backing) document.addEventListener('vq-paper-ready', event => {
    if (owner && event.target instanceof Element && event.target.contains(owner)) refresh()
  },{signal,capture:true})
  signal.addEventListener('abort', () => observer.disconnect(), { once: true })
  return {
    bind(thumb?: HTMLElement) {
      owner = thumb
      dirty = true
      observer.disconnect()
      for (let node = thumb?.closest('[data-adjust]'); node; node = node.parentElement) {
        observer.observe(node, { attributes: true })
      }
    },
    update(thumb: HTMLElement) {
      if (!dirty) return valid
      dirty = false
      const bend = thumb.querySelector('.vq-adjust-bend')
      const scene = backing?.(thumb)
      renderer.backing?.(scene?.image,scene?.region)
      if (!bend) {
        valid = !!scene && !!renderer.backing
        if (valid) renderer.colors(0,0,0,document.documentElement.dataset.theme === 'dark' ? 0x313133 : 0x5f5f73)
        else renderer.hide()
        return valid
      }
      const color = readRail(bend, !!scene && !!renderer.backing && !!thumb.closest('.vq-adjust-range'))
      valid = !!color
      if (color) {
        const ink = rgb(color.on)
        renderer.colors(ink, rgb(color.paper), ink, rgb(color.off))
      } else renderer.hide()
      return valid
    }
  }
}

function track(t: Thumb) {
  const toggle = t.kind === 'switch'
  const segmented = t.kind === 'segments'
  const path = t.element.closest<HTMLElement>('.vq-adjust-path,.vq-adjust-segments')
  if (!path) throw new Error('Track lost')
  const width = t.element.offsetWidth, height = t.element.offsetHeight
  const bounds = path.getBoundingClientRect()
  const frame: Frame = {
    element: t.element, width, height, mode: toggle ? 2 : segmented ? 3 : 1, lift: t.lift,
    direction: t.reversed ? -1 : 1, fill: t.fill,
    left: 0, right: 0, light: -.58
  }
  return { frame, path, bounds, sample: t, rtl: getComputedStyle(t.element).direction === 'rtl' }
}

function project({ frame, bounds: { width }, sample: t, rtl }: ReturnType<typeof track>) {
  const center = frame.mode === 3 ? t.value : (rtl ? 1 - t.value : t.value) * width
  if (frame.mode === 3) frame.width = t.fill
  const margin = frame.mode === 2 ? rail.switchCap : frame.mode === 3 ? 0 : rail.cap
  frame.lift = t.lift
  frame.focus = t.focus
  frame.scaleX = t.scaleX
  frame.scaleY = t.scaleY
  frame.thin = t.thin
  frame.tip = t.tip
  frame.fill = t.kind === 'switch' ? t.fill : Math.max(0, t.fill + t.tip + (t.reversed ? -t.shift : t.shift))
  frame.left = -center - margin - t.shift
  frame.right = width - center + margin - t.shift
  frame.light = t.light ?? -.46
  frame.contact = t.contact ?? [0,0]
  return frame
}

function reflow(active: ReturnType<typeof track>) {
  const bounds = active.path.getBoundingClientRect()
  if (bounds.width === active.bounds.width && bounds.height === active.bounds.height) return false
  active.bounds = bounds
  const { element } = active.sample
  active.frame.height = element.offsetHeight
  if (active.frame.mode !== 3) active.frame.width = element.offsetWidth
  return true
}

function bindControls(signal: AbortSignal, renderer: Renderer, draw: (frame?: Frame) => void, backing?: Backing) {
  let active: ReturnType<typeof track> | undefined
  let pending = 0
  const colors = palette(renderer, schedule, signal, backing)
  const observer = window.ResizeObserver ? new ResizeObserver(resize) : undefined
  if (!observer) window.addEventListener('resize',resize,{signal})
  // A stopped finger emits no more samples. Watch only the stationary path,
  // never the animating shell. Refresh the optical registration before paint.
  function resize() {
    if (!active || !reflow(active)) return
    colors.bind(active.sample.element)
    cancelFrame(pending)
    paint()
  }
  function schedule() {
    if (!pending) pending = requestFrame(paint)
  }
  function paint() {
    pending = 0
    if (!active?.sample.element.isConnected || !glassAllowed() || document.documentElement.dataset.tier !== 'L2') {
      active = undefined
      observer?.disconnect()
      colors.bind()
      draw()
    } else if (colors.update(active.sample.element)) draw(project(active))
  }
  document.addEventListener(lensEvent, event => {
    const t = (event as CustomEvent<Thumb>).detail
    if (event.target !== t?.element || !(t?.element instanceof HTMLElement)) return
    if (t.kind === 'segments' && !backing) return
    if (!t.active) {
      if (active?.sample.element !== t.element) return
      active = undefined
      return schedule()
    }
    if (active?.sample.element !== t.element) {
      // A returning spring keeps its CSS projection. Its late ticks must
      // never move the shared WebGL canvas off the newly held thumb.
      if (active && !t.claim) return
      active = track(t)
      observer?.disconnect()
      observer?.observe(active.path)
      colors.bind(t.element)
    } else active.sample = t
    // Draw the optical layer on the same tick as its shell.
    cancelFrame(pending)
    paint()
  }, { signal })
  watchPreferences(() => { if (active) schedule() },signal)
  signal.addEventListener('abort', () => {
    cancelFrame(pending)
    observer?.disconnect()
  }, { once: true })
  return () => !!active
}

const occupied = new WeakSet<Document>()
const unit = { u:0, v:0, du:1, dv:1 }

/** Inject the optional renderer only when L2 is requested. The host owns theme and fallback. */
export function bindOptics<T extends Renderer>(open: Open<T>, signal: AbortSignal,
  failure: () => void, restore?: () => void, backing?: Backing) {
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
    },backing)
    watchPreferences(() => {
      if (document.documentElement.dataset.tier !== 'L2') release()
      else if (document.hidden) renderer?.hide()
      else if (!glassAllowed()) release()
      else if (!held()) restore?.()
    },scope.signal)
    return { renderer, held, draw, release }
  } catch { fail(); return }
}
