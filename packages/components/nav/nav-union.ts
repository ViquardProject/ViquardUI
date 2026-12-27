import { union as msFor } from '../../tokens/timing.js'
import { softPixels } from '../../tokens/budget.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { glassAllowed, motionAllowed, watchPreferences } from '../../dom/preferences.js'
import { bindPull } from '../../dom/point.js'
import { pinch } from '../../core/fusion.js'
import { clamp } from '../../core/geometry.js'
import { filteredSpeed, spring } from '../../core/adjust-motion.js'
import { recoil, recoilMs, rubber } from '../../core/elastic.js'
import { surfaces, type Frame, type Pose } from './nav-union-surface.js'

export interface UnionOptions {
  /** Bound the leading action to this region while the pointer is down. */
  bounds?: HTMLElement
  /** Explicit, untransformed object-fit:cover image under the buttons. */
  background?: HTMLImageElement
  /** Pulls preview a value. Both release and cancellation restore the last explicit setting. */
  onPull?: (progress: number, phase: 'preview' | 'commit' | 'cancel') => void
}

function measure(pair: HTMLElement): Frame | undefined {
  const style = getComputedStyle(pair)
  const width = parseFloat(style.width), radius = parseFloat(style.height) / 2
  if (!(radius > 1 && width >= radius*4)) return
  return { joined:width - 2*radius, apart:2*radius + (parseFloat(style.columnGap) || 0),
    radius, sign:style.direction === 'rtl' ? -1 : 1 }
}

function endpoint(frame: Frame, progress: number): Pose {
  return {progress,x:frame.joined + (frame.apart-frame.joined)*progress,y:0,vx:0,vy:0}
}

// Let the joined film compress on inward pulls and the return overshoot.
// Keep the two actions distinct, including when regrabbing mid-rebound.
function compress(size: Frame, from: number, x: number, detached = false) {
  // A pair returning to separate circles may use the gap, never overlap.
  const start = Math.min(detached ? size.apart : size.joined, size.apart, from)
  const floor = (detached ? 2 : 1.74)*size.radius
  return x >= start ? x : start + rubber(x-start, start-floor)
}

// The two detents may be just five pixels apart. The elastic travel extends
// beyond them. Measure one vector to preserve the finger's angle in RTL too.
function contact(pair: HTMLElement, bounds: HTMLElement, size: Frame, from: Pose, separate: boolean) {
  const {radius:r,sign,joined} = size
  const anchor = pair.getBoundingClientRect(), box = bounds.getBoundingClientRect()
  const x = sign > 0 ? anchor.right - box.left : box.right - anchor.left
  const max = Math.max(joined + 1.5*r,x - 2*r)
  const top = Math.min(0,box.top - anchor.top), bottom = Math.max(0,box.bottom - anchor.bottom)
  const initial = Math.hypot(from.x,from.y)
  const range = Math.max(size.apart-joined,1.25*r)
  const distance = initial - joined
  function point(dx: number, dy: number) {
    const length = Math.hypot(dx,dy)
    const scale = length ? rubber(length,4.5*r,1.05)/length : 0
    const u = Math.min(max,compress(size,from.x,from.x-dx*sign*scale,separate))
    const v = clamp(from.y + dy*scale,top,bottom)
    // Proximity alone never joins two independent actions. Preserve their
    // silhouettes until the user explicitly chooses a grouped setting.
    if (separate) return {x:u,y:v,progress:1}
    const change = Math.hypot(u,v) - initial
    const inward = distance > .01 ? from.progress/distance : 1/range
    const p = from.progress + change*(change < 0 ? inward : 1/range)
    // A regrab during a long return must stay detached until the discs
    // are close enough to share the bounded film again.
    return { x:u,y:v,progress:clamp(Math.max(p,(distance+change)/range)) }
  }
  return point
}

function movie(pair: HTMLElement, surface: ReturnType<typeof surfaces>) {
  let size: Frame | undefined
  let target = Number(pair.hasAttribute('data-split'))
  let pose: Pose | undefined
  let frame = 0, speed = 0
  const path = typeof CSS !== 'undefined' && CSS.supports('clip-path','path(evenodd,"M0 0H1V1Z")')
  function stop() {
    cancelFrame(frame)
    frame = 0
    pair.removeAttribute('data-union-moving')
  }
  function draw(box: Frame, next: Pose, active: boolean) {
    pose = next
    if (path) surface.paint(box,next,active)
  }
  function rest() {
    stop()
    speed = 0
    size ??= measure(pair)
    if (size) draw(size,endpoint(size,target),target !== 0 && target !== 1)
    else surface.reset()
  }
  function animate(next: number, released = false) {
    stop()
    const box = size ??= measure(pair)
    const from = pose
    target = next
    pair.toggleAttribute('data-split',target > pinch)
    if (!box || !from || !pair.isConnected || !path || !motionAllowed() || pair.hasAttribute('data-menu-origin')) return rest()
    const to = endpoint(box,target)
    if (from.progress === target && from.x === to.x && !from.y) return rest()
    if (!pair.matches('[data-union-blend],[data-union-free]')) draw(box,from,true)
    const run = landing(box,from,to,speed,released)
    pair.setAttribute('data-union-moving','')
    function step(now: number) {
      const sample = run(now)
      if (!sample || !pair.isConnected) return rest()
      speed = sample.speed
      draw(box!,sample.pose,true)
      frame = requestFrame(step)
    }
    frame = requestFrame(step)
  }
  function scrub(p: number) {
    target = p
    pair.toggleAttribute('data-split',p > pinch)
    rest()
  }
  function sync(box = measure(pair)) { size = box; rest() }
  const current = () => ({size,pose,target})
  return { current, animate, scrub, stop, sync, draw, resetSpeed: () => { speed = 0 } }
}

// Preserve the velocity at an interruption. Never interpolate a long empty
// strip of glass across the gap when the detached disc returns from far away.
function landing(frame: Frame, from: Pose, to: Pose, velocity: number, released: boolean) {
  const start = performance.now()
  const duration = released ? recoilMs : to.progress ? msFor.split : msFor.join
  const omega = 7.6e3 / duration
  function travel(x: number,v: number,target: number,dt: number) {
    if (!released) return spring(x,v,target,dt,omega,.86)
    // Discard excessive flick speed near home to avoid a second detachment.
    const limit = Math.abs(x-target)*12
    return recoil(x,clamp(v,-limit,limit),target,dt)
  }
  return (now: number) => {
    const dt = Math.max(0,now-start)
    if (dt >= duration) return
    const t = released ? recoil(from.progress,velocity,to.progress,dt) :
      spring(from.progress,velocity,to.progress,dt,omega,.88)
    const u = travel(from.x,from.vx,to.x,dt)
    const v = travel(from.y,from.vy,0,dt)
    const x = compress(frame,from.x,u.x,from.progress === 1 && to.progress === 1)
    const range = Math.max(frame.apart-frame.joined,1.25*frame.radius)
    const p = clamp(Math.max(t.x,(Math.hypot(x,v.x)-frame.joined)/range))
    const pose = {progress:p,x,y:v.x,vx:u.v,vy:v.v}
    return {pose,speed:t.v}
  }
}

function pull(pair: HTMLElement, first: HTMLElement, controls: ReturnType<typeof movie>,
  options: UnionOptions, signal: AbortSignal) {
  // An unconsumed touch drag can suppress the next tap as a fling stop.
  // Consume only a claimed single-finger pull. Keep native taps and pinch.
  let dragging = false
  first.addEventListener('touchmove', event => {
    if (dragging && event.touches.length === 1 && event.cancelable) event.preventDefault()
  }, { signal, passive:false })
  return bindPull(first,() => {
    if (pair.hasAttribute('data-menu-origin')) return
    if (!controls.current().size) controls.sync()
    const {size,pose:from,target} = controls.current()
    if (!size || !from) return
    const point = contact(pair,options.bounds ?? pair.parentElement ?? pair,size,from,target===1 && from.progress===1)
    controls.stop()
    controls.resetSpeed()
    pair.setAttribute('data-union-hold','')
    let last = performance.now(), value = from, still = 0, preview = target
    function relax(now: number) {
      still = 0
      const decay = Math.exp(-Math.max(0,now-last)/43)
      if (decay > .025 && glassAllowed()) still = requestFrame(relax)
      else value = {...value,vx:0,vy:0}
      controls.draw(size!,{...value,vx:value.vx*decay,vy:value.vy*decay},true)
    }
    function sample() {
      dragging = true
      cancelFrame(still)
      still = 0
    }
    function move(dx: number,dy: number) {
      const next = point(dx,dy)
      const now = performance.now(), dt = Math.max(1,now-last)
      if (value.x === next.x && value.y === next.y && !value.vx && !value.vy) return
      const speed = (prior: number,d: number) => clamp(filteredSpeed(prior,d,dt),-950,950)
      const vx = speed(value.vx,next.x-value.x), vy = speed(value.vy,next.y-value.y)
      last = now
      value = {...next,vx,vy}
      pair.toggleAttribute('data-split',next.progress > pinch)
      const rich = glassAllowed()
      controls.draw(size!,rich ? value : {...value,vx:0,vy:0},true)
      if (rich && next.progress === 1 && Math.abs(vx)+Math.abs(vy)>5) still = requestFrame(relax)
      // A regrab may start detached while the slider already shows home.
      if (preview !== next.progress) {
        preview = next.progress
        options.onPull?.(preview,'preview')
      }
    }
    function end(cancel: boolean,moved: boolean) {
      dragging = false
      cancelFrame(still)
      pair.removeAttribute('data-union-hold')
      if (signal.aborted) return
      controls.animate(target,moved)
      if (moved) options.onPull?.(target,cancel ? 'cancel' : 'commit')
    }
    return {sample,move,end}
  },signal)
}

function observe(pair: HTMLElement, controls: ReturnType<typeof movie>, cancel: () => void,
  invalidate: (()=>void) | undefined, signal: AbortSignal) {
  function fit() {
    const box = measure(pair)
    if (!box) return
    const halo = box.radius*2 + 30
    const pixels = Math.max(Math.max(box.joined+box.radius*1.5,box.apart)+halo,2*halo) * halo * (devicePixelRatio || 1)**2
    pair.toggleAttribute('data-union-live',pixels <= softPixels)
    const old = controls.current().size
    if (old && old.joined === box.joined && old.radius === box.radius && old.apart === box.apart && old.sign === box.sign) return
    cancel()
    controls.sync(box)
    invalidate?.()
  }
  const watch = new MutationObserver(changes => {
    if (changes.some(x => x.attributeName === 'data-menu-origin')) {
      cancel()
      controls.sync()
    } else if (pair.querySelector('[data-primary]:is(:disabled,[aria-disabled=true])')) cancel()
    else fit()
  })
  watch.observe(pair,{attributeFilter:['data-menu-origin','dir','style','class']})
  watch.observe(pair.querySelector('[data-primary]')!,{attributeFilter:['disabled','aria-disabled']})
  for (let el=pair.parentElement;el;el=el.parentElement) watch.observe(el,{attributeFilter:['dir']})
  const resize = typeof ResizeObserver === 'undefined' ? undefined : new ResizeObserver(fit)
  resize?.observe(pair)
  window.addEventListener('resize',fit,{signal})
  watchPreferences(() => {
    if (document.hidden) cancel()
    const {size,pose} = controls.current()
    // A tier change changes paint, not geometry. Resize and direction are
    // already observed above. Do not force document layout on a downgrade.
    if (!pair.hasAttribute('data-union-hold')) {
      if (size && (!motionAllowed() || !pair.hasAttribute('data-union-moving'))) controls.sync(size)
      return
    }
    if (size && pose && !glassAllowed()) controls.draw(size,{...pose,vx:0,vy:0},true)
  },signal)
  signal.addEventListener('abort', () => {
    controls.stop()
    pair.removeAttribute('data-union-live')
    watch.disconnect()
    resize?.disconnect()
  },{once:true})
  fit()
}

export function glassUnion(pair: HTMLElement, signal: AbortSignal, options: UnionOptions = {}) {
  const first = pair.querySelector<HTMLElement>(':scope > button[data-primary]')
  const second = pair.querySelector<HTMLElement>(':scope > button[aria-haspopup=menu]')
  if (!first || !second || signal.aborted) throw new Error('Missing live glass actions')
  const surface = surfaces(pair,first,second,signal,options.background)
  const controls = movie(pair,surface)
  const cancel = pull(pair,first,controls,options,signal)
  observe(pair,controls,cancel,surface.invalidate,signal)
  function setSplit(split: boolean) {
    if (signal.aborted) return
    cancel()
    controls.animate(Number(split))
  }
  function scrub(progress: number) {
    if (signal.aborted || !Number.isFinite(progress)) return
    cancel()
    controls.scrub(clamp(progress))
  }
  return Object.assign(setSplit,{scrub,progress:() => controls.current().pose?.progress ?? controls.current().target})
}
