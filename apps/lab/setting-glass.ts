import { bounds, clearProjection, expose, moving as flightState, paneRadius, projecting, type Layer } from './surfaces-projection.js'
import { registerPlane } from './planes.js'
import { exposePaper, panelInk, projection, type Shape } from './setting-rim.js'
import { previewPixels } from '../../packages/tokens/budget.js'
import { glassAllowed as enabled } from '../../packages/dom/preferences.js'
import { requestFrame, cancelFrame } from '../../packages/dom/scheduler.js'
import { observe, settleAfterScroll } from './setting-watch.js'
import { box, measure, paintScene, type Rect } from './scenery.js'

/** Some engines accept backdrop-filter but fail to blur fixed descendants. */
export const needsProjection = () => !CSS.supports('backdrop-filter: blur(1px)') ||
  CSS.supports('(-webkit-backdrop-filter: blur(1px)) or (-moz-appearance: none)')

type Brush = CanvasRenderingContext2D
const root = document.documentElement
// The input owns the new value before the root's inherited tint is
// committed. Both projections and CSS read the same value in this frame.
const tint = () => (document.getElementById('lab-tint') as HTMLInputElement).valueAsNumber / 100

function brush(willReadFrequently = false) {
  return document.createElement('canvas').getContext('2d',{willReadFrequently})
}

function size(p: Brush, width: number, height: number, scale: number, pad = 0) {
  const w = Math.max(1,Math.floor((width + 2*pad)*scale)), h = Math.max(1,Math.floor((height + 2*pad)*scale))
  if (p.canvas.width !== w) p.canvas.width = w
  if (p.canvas.height !== h) p.canvas.height = h
  const sx = w / (width + 2*pad), sy = h / (height + 2*pad)
  p.setTransform(sx,0,0,sy,pad*sx,pad*sy)
}

// Halve with bilinear filtering at every pass. A single large downscale can
// skip narrow strokes entirely and make the centre flicker during scrolling.
function diffuse(low: Brush, source: HTMLCanvasElement, area: Rect, spread: number, soften = false) {
  let w = Math.ceil(source.width/2), h = Math.ceil(source.height/2)
  if (low.canvas.width !== w) low.canvas.width = w
  if (low.canvas.height !== h) low.canvas.height = h
  low.drawImage(source,0,0,w,h)
  const width = Math.ceil((area.w + 32)/spread), height = Math.ceil((area.h + 32)/spread)
  while (w > width && h > height) {
    const x = Math.max(width,Math.ceil(w/2)), y = Math.max(height,Math.ceil(h/2))
    low.drawImage(low.canvas,0,0,w,h,0,0,x,y)
    w = x
    h = y
  }
  // Average neighbouring text samples before magnifying them. Sample at
  // half-texel centres and remove the corresponding half-pixel border.
  if (soften && w > 1 && h > 1) {
    low.drawImage(low.canvas,0,0,w,h,-.5,-.5,w,h)
    return { canvas:low.canvas,w:w-1,h:h-1,x:(area.w+32)/(2*w),y:(area.h+32)/(2*h) }
  }
  return { canvas:low.canvas,w,h,x:0,y:0 }
}

function transmit(dst:Brush, scene:ReturnType<typeof diffuse>, area:Rect, shapes:Shape[], alpha:number) {
  for (const shape of shapes) {
    dst.save()
    box(dst,shape.x,shape.y,shape.w,shape.h,shape.radius)
    dst.clip()
    dst.globalAlpha = alpha
    // Keep the flat centre registered to the original crop. Even a slight
    // scale here causes a second edge when the pane crosses a thin line.
    dst.drawImage(scene.canvas,0,0,scene.w,scene.h,scene.x-16,scene.y-16,area.w+32-2*scene.x,area.h+32-2*scene.y)
    dst.restore()
  }
}

function optics(layer: Layer, menu = false, movingPane = false, panel?:HTMLElement) {
  const dst = brush(), source = brush(true), low = brush()
  if (!dst || !source || !low) return
  const canvas = dst.canvas
  const rim = projection(dst,source)
  canvas.setAttribute('aria-hidden','true')
  canvas.setAttribute('data-' + layer + '-glass','')
  let cards = new WeakMap<Element,Rect>()
  let rows: ReturnType<typeof measure> = [], viewport:Rect|undefined, zoomable = false
  function draw(area: Rect, shapes: Shape[], dirty: boolean, shift: number, panes: number, wash: number) {
    if (!dst || !source || !low) return
    const fine = root.dataset.tier === 'L2', dark = root.dataset.theme === 'dark'
    const budget = previewPixels.projection[fine ? 'L2' : 'L1']
    const cap = layer === 'pane' ? budget.pane / panes : budget[layer]
    const scale = Math.min(fine && layer === 'pane' ? Math.min(2,devicePixelRatio) : 1, Math.sqrt(cap / ((area.w + 32) * (area.h + 32))))
    size(dst,area.w,area.h,scale)
    size(source,area.w,area.h,scale,16)
    if (dirty || !viewport || area.x - 16 < viewport.x || area.y - 16 < viewport.y ||
        area.x + area.w + 16 > viewport.x + viewport.w || area.y + area.h + 16 > viewport.y + viewport.h) {
      // Measure the travel corridor once. Reprojection changes the crop and
      // curvature on every frame, without measuring all the cards again.
      viewport = movingPane ? { x:scrollX-32,y:scrollY-208,w:innerWidth+64,h:innerHeight+416 } :
        { x:area.x-16,y:area.y-208,w:area.w+32,h:area.h+416 }
      cards = new WeakMap()
      rows = measure(viewport,cards)
    }
    const face = dst
    const {canvas} = source
    dst.clearRect(0,0,area.w,area.h)
    const density = tint()
    const alpha = 1 - Math.max(0,density-.5)
    let ink: 'black' | 'white' | undefined
    zoomable = paintScene(source,rows,area,dark,layer === 'pane' || layer === 'setting' ? () => {
      const scene = diffuse(low,canvas,area,8+16*density)
      const image = low.getImageData(0,0,scene.w,scene.h)
      ink = panelInk(image,panel?.dataset.glassInk,area)
      exposePaper(image,ink)
      low.putImageData(image,0,0)
      transmit(face,scene,area,shapes,1)
    } : undefined)
    const reading = layer === 'pane' || ink
    if (wash && !ink) {
      // When only public text is available, separate the two reading
      // planes. The sharp source still supplies every edge ray.
      const scene = diffuse(low,canvas,area,menu ? 10 : 14,layer === 'setting')
      const transmission = dark ? .30 - .21 * density : .34 - .23 * density
      transmit(dst,scene,area,shapes,reading ? alpha : Math.min(.74,transmission*wash))
    }
    const strength = reading ? 1 : wash ? .73 * Math.sqrt(wash) : .88
    rim(area,shapes,Math.min(1,strength * (1-.38*density)),shift,fine,dark)
    if (panel && panel.dataset.glassInk !== ink) {
      if (ink) panel.dataset.glassInk = ink
      else delete panel.dataset.glassInk
    }
  }
  return { canvas,draw,card:(node:Element)=>cards.get(node),hasCover:() => zoomable }
}

function washStrength(layer: Layer) {
  if (layer === 'player') return root.dataset.theme === 'dark' ? 3 : 2.3
  return 1
}

function attach(panel: HTMLElement, signal: AbortSignal, layer: Layer) {
  let surface: ReturnType<typeof optics>, cancelExposure: ReturnType<typeof settleAfterScroll> | undefined
  const pane = layer === 'pane', live = layer === 'player' && panel.hasAttribute('data-live')
  const menu = panel.matches('.vq-nav-menu,.vq-union-menu,.vq-choices,.vq-nav-sheet[data-fine]')
  const project = pane && projecting(panel)
  let frame = 0, dirty = true, moving = false, key = '', lastY = scrollY, radius = 0, area: Rect | undefined
  function clear() {
    cancelExposure?.()
    cancelExposure = undefined
    cancelFrame(frame)
    frame = 0
    registerPlane(panel)
    delete panel.dataset.glassInk
    surface?.canvas.remove()
    surface = area = undefined
    if (pane) { clearProjection(panel); key = '' }
  }
  function render() {
    frame = 0
    if (!enabled() || panel.hidden) return clear()
    const flight=project && flightState(panel,schedule)
    // Fixed bars and the sticky settings shell share the window's delta.
    // Re-read layout only for an actual invalidation or a moving popup.
    const next: Rect = !pane && !dirty && area ? { ...area,y:area.y + scrollY - lastY } : bounds(panel,layer,project)
    if (next.w < 1 || next.h < 1 || (!flight && (next.w<28 || next.h<24 || panel.matches('[data-full]:not(.vq-nav-sheet)')))) return clear()
    const full = panel.hasAttribute(root.dataset.tier === 'L2' ? 'data-frost' : 'data-small')
    const state = [next.x,next.y,next.w,next.h,tint(),full,flight].join('/')
    const changed = dirty || area?.x !== next.x || area?.w !== next.w || area?.h !== next.h
    const scroll = moving || flight, stale = dirty
    moving = dirty = false
    if (pane && !changed && key === state) return
    surface ??= optics(layer,menu,project,panel)
    if (!surface) return
    const { canvas,draw } = surface
    key = state
    area = next
    if (changed) rememberSize()
    if (changed || project) radius = paneRadius(panel,next.h,project ? next.w/panel.offsetWidth : undefined)
    const shift = pane || live ? 0 : Math.min(2,Math.max(-2,(scrollY - lastY) * .09))
    lastY = scrollY
    const wash = live ? 0 : washStrength(layer)
    draw(next,[{x:0,y:0,w:next.w,h:next.h,radius}],project?stale:changed,shift,panel.dataset.vqPane === '3' ? 3 : 1,wash)
    cancelExposure?.()
    registerPlane(panel,canvas)
    const publish = expose(panel,canvas,pane,scroll,flight,next.w)
    cancelExposure = publish ? settleAfterScroll(publish,canvas.isConnected) : undefined
    if (shift) schedule()
  }
  function schedule(stale = false, scroll = false) {
    dirty ||= stale
    moving ||= scroll
    if (!enabled()) return clear()
    if (!frame) frame = requestFrame(render)
  }
  const rememberSize=observe(panel,signal,schedule,() => area,() => surface)
  signal.addEventListener('abort',clear,{once:true})
  // Let focus and scroll locking finish before measuring the new drawer.
  if (panel.classList.contains('lab-side-panel')) schedule()
  else render()
}

export function settingGlass(panel: HTMLElement, signal: AbortSignal) {
  let active: AbortController | undefined
  signal.addEventListener('abort', () => active?.abort(), { once: true })
  return (show: boolean) => {
    // Only the drawer reverses with the same projection. The player also
    // calls show(true) when switching between edge-only and full sampling.
    if (show && active && panel.classList.contains('lab-side-panel')) return
    active?.abort()
    active = show ? new AbortController() : undefined
    if (active) attach(panel,active.signal,panel.classList.contains('song-panel') ? 'player' : 'setting')
  }
}

// Keep the last shared strip while the header overlaps content. Only resample
// on a change to the geometry, source or scroll position. Never cover the title.
function tools(main: HTMLElement, signal: AbortSignal) {
  const bar = main.querySelector<HTMLElement>('.lab-toolbar')!
  const targets = '.lab-search,.lab-display,.lab-rail-toggle,#lab-open,#lab-scene-tools :is(.vq-toolgroup,[data-overflow])'
  let surface: ReturnType<typeof optics>, frame = 0, dirty = true
  let shapes: Shape[] = [], area: Rect | undefined
  function stop() {
    cancelFrame(frame)
    frame = 0
    surface?.canvas.remove()
    surface = area = undefined
  }
  function visible() {
    return enabled() && scrollY > 0 && !main.inert &&
      !main.matches('[data-scene=document],[data-scene=project]')
  }
  function draw() {
    frame = 0
    if (!visible()) return stop()
    if (dirty || !area) {
      const r = bar.getBoundingClientRect()
      area = { x:r.left + scrollX,y:scrollY,w:r.width,h:r.height }
      rememberSize()
      shapes = []
      for (const node of bar.querySelectorAll<HTMLElement>(targets)) {
        const b = node.getBoundingClientRect()
        if (b.width && b.height) shapes.push({x:b.left-r.left,y:b.top-r.top,w:b.width,h:b.height,radius:b.height/2})
      }
    }
    if (!shapes.length || !area.w || !area.h) return stop()
    area.y = scrollY
    surface ??= optics('tool')
    if (!surface) return
    surface.draw(area,shapes,dirty,0,1,2.35)
    dirty = false
    if (!surface.canvas.isConnected) bar.append(surface.canvas)
  }
  function schedule(stale = false) {
    dirty ||= stale
    if (!visible()) return stop()
    if (!frame) frame = requestFrame(draw)
  }
  const reset = new MutationObserver(() => schedule(true))
  reset.observe(bar,{attributeFilter:['class']})
  reset.observe(main,{attributeFilter:['inert','data-scene']})
  reset.observe(bar.querySelector('#lab-scene-tools')!,{subtree:true,childList:true,attributeFilter:['hidden']})
  const rememberSize=observe(bar,signal,schedule,() => area,() => surface)
  signal.addEventListener('abort',() => { reset.disconnect(); stop() },{once:true})
  schedule(true)
}

// Registration also survives temporary accessibility changes on an open
// popup. A detached or closed panel releases all sampling and scroll listeners.
export function paneGlass(main: HTMLElement, signal: AbortSignal) {
  const jobs = new Map<HTMLElement,AbortController>()
  const cleanup = new MutationObserver(() => {
    for (const [panel,ctl] of jobs) {
      if (panel.isConnected && panel.hasAttribute('data-vq-pane') && !panel.hidden &&
        (!(panel instanceof HTMLDialogElement) || panel.open)) continue
      ctl.abort()
      jobs.delete(panel)
    }
    if (!jobs.size) cleanup.disconnect()
  })
  const layouts = new MutationObserver(entries => {
    for (const entry of entries) {
      const panel = entry.target
      // Inline search can release its surface without hiding the form.
      if (!(panel instanceof HTMLElement) || !panel.hasAttribute('data-vq-pane') ||
        !panel.isConnected || panel.hidden || jobs.has(panel)) continue
      if (!jobs.size) cleanup.observe(main,{subtree:true,childList:true,attributeFilter:['hidden','open','data-vq-pane']})
      const ctl = new AbortController()
      jobs.set(panel,ctl)
      attach(panel,ctl.signal,'pane')
    }
  })
  layouts.observe(main,{subtree:true,attributeFilter:['data-vq-pane']})
  tools(main,signal)
  signal.addEventListener('abort',() => {
    layouts.disconnect()
    cleanup.disconnect()
    for (const ctl of jobs.values()) ctl.abort()
    jobs.clear()
  },{once:true})
}
