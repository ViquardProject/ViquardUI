import { rubber } from '../../core/elastic.js'
import { expandSheet } from '../../core/nav.js'
import { stopSurface } from '../../dom/presence.js'
import { motion } from '../../tokens/index.js'

export type PickerPose = {shift:number,side:number,height:number,radius:number,foot:number}

interface Drag {
  id: number
  x: number
  y: number
  start: PickerPose
  time: number
  previous: number
  speed: number
  distance: number
  yLimit: number
  height: number
  active: boolean
}

/** CSS px，使用松开时的最后坐标。停顿超过 80 ms 或倒退的时戳不能贡献速度。 */
function sample(drag: Drag, event: PointerEvent): void {
  const dt = event.timeStamp - drag.time
  if (dt > 80 || dt < 0) drag.speed = 0
  else if (dt > 0 && event.clientY !== drag.previous) drag.speed = (event.clientY - drag.previous) / dt
  if (event.clientY !== drag.previous) drag.time = event.timeStamp
  drag.previous = event.clientY
  const distance=drag.start.shift+event.clientY-drag.y
  const low=Math.min(0,drag.start.shift), high=Math.max(drag.start.shift,drag.yLimit)
  drag.distance=distance<low ? low+rubber(distance-low,8,.55) :
    distance>high ? high+rubber(distance-high,24,.55) : distance
}

// Read the glass before cancelling either the opening morph or a detent
// transition. Both edges and both corner pairs belong to this frame.
export function catchPicker(panel:HTMLDialogElement):PickerPose {
  const r=panel.getBoundingClientRect()
  const shift=r.top-(window.visualViewport?.offsetTop ?? 0)-12
  const side=(document.documentElement.clientWidth-r.width)/2
  const style=getComputedStyle(panel)
  const radius=parseFloat(style.borderTopLeftRadius)*r.width/panel.offsetWidth
  const foot=parseFloat(style.borderBottomLeftRadius)*r.width/panel.offsetWidth
  if (panel.hasAttribute('data-enter')) stopSurface(panel)
  return {shift,side,height:r.height,radius,foot}
}

function shape(shift:number,limit:number,height:number):PickerPose {
  const ratio=Math.max(0,Math.min(1,shift/limit))
  const side=8*ratio
  return {shift,side,height:height-shift-side,radius:38+4*ratio,foot:42*ratio}
}

function paint(panel:HTMLDialogElement,pose:PickerPose) {
  panel.style.setProperty('--vq-snap-veil',Math.min(100,Math.max(0,pose.side*12.5))+'%')
  for(const key of ['shift','side','height','radius','foot'] as const){
    panel.style.setProperty('--vq-snap-'+key,pose[key]+'px')
  }
}

// A touch can start partway through a button-to-sheet morph. Fade the
// difference from the ordinary detent path as the finger travels.
function follow(panel:HTMLDialogElement,drag:Drag) {
  const {start,distance,yLimit,height}=drag
  const p=shape(distance,yLimit,height)
  const t=Math.min(1,Math.abs(distance-start.shift)/78)
  if(t<1){
    const base=shape(start.shift,yLimit,height)
    const mix=1-t*t*(3-2*t)
    for(const k of ['side','height','radius','foot'] as const)p[k]+=(start[k]-base[k])*mix
  }
  paint(panel,p)
}

const flights = new WeakMap<HTMLDialogElement, Animation>()

export function rest(panel: HTMLDialogElement) {
  const flight = flights.get(panel)
  flights.delete(panel)
  // A resize can leave the very same percentage width and corner targets.
  // Those transitions survive removal of data-landing unless cancelled.
  if (flight && flight.playState !== 'finished') {
    for (const animation of panel.getAnimations()) {
      if ('transitionProperty' in animation) animation.cancel()
    }
  }
  panel.removeAttribute('data-enter')
  panel.removeAttribute('data-grab')
  panel.removeAttribute('data-landing')
  panel.style.removeProperty('--vq-snap-veil')
  for(const k of ['shift','side','height','radius','foot']) panel.style.removeProperty('--vq-snap-'+k)
}

function finishFlight(panel: HTMLDialogElement, animation: Animation | undefined) {
  if (!animation) return rest(panel)
  flights.set(panel, animation)
  // Switching to reduced motion cancels CSS transitions without an end event.
  const end = () => { if (flights.get(panel) === animation) rest(panel) }
  void animation.finished.then(end, end)
}

/** The top follows the handle. The lower corners close only as the bottom reaches the screen. */
export function land(panel: HTMLDialogElement, start: PickerPose, expanded: boolean) {
  const height = parseFloat(panel.style.getPropertyValue('--vq-view-height'))
  const limit = parseFloat(panel.style.getPropertyValue('--vq-pick-shift'))
  const target = expanded ? 0 : limit
  rest(panel)
  if (!panel.getAnimations || !height) return
  const end=shape(target,limit,height)
  if (Math.abs(start.shift-target)<.25 && Math.abs(start.height-end.height)<.25 && Math.abs(start.side-end.side)<.25) return
  paint(panel,start)
  panel.setAttribute('data-grab', '')
  void panel.offsetHeight
  panel.setAttribute('data-landing', '')
  panel.removeAttribute('data-grab')
  paint(panel,end)
  const travel = panel.getAnimations().find(animation => 'transitionProperty' in animation &&
    animation.transitionProperty === 'transform')
  finishFlight(panel,travel ?? panel.getAnimations().find(a=>'transitionProperty' in a))
}

/** 贝塞尔起始切线与松手速度相接。全高端不允许越过屏底，半高端可轻微回弹。 */
function releaseCurve(panel: HTMLDialogElement, drag: Drag, expanded: boolean) {
  const remaining = (expanded ? 0 : drag.yLimit) - drag.distance
  const slope = Math.abs(remaining) < 1 ? 0 : drag.speed * motion.morph.ms / remaining
  const tangent = Math.max(-.2, Math.min(.82, .21 * slope))
  const end = expanded ? 1 : 1.16
  panel.style.setProperty('--vq-sheet-ease', 'cubic-bezier(.21,' + tangent + ',.4,' + end + ')')
}

export function grabSheet(handle: HTMLElement, panel: HTMLDialogElement, signal: AbortSignal,
  settle: (expanded: boolean, start: PickerPose) => void): () => void {
  let drag: Drag | undefined
  const cancel = () => {
    if (!drag) return
    const id = drag.id
    drag = undefined
    if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id)
    rest(panel)
  }
  handle.addEventListener('pointerdown', event => {
    if (!event.isPrimary || event.button !== 0 || drag || panel.hasAttribute('data-leaving')) return
    const height = parseFloat(panel.style.getPropertyValue('--vq-view-height'))
    if (!panel.hasAttribute('data-compact') || !(height > 0)) return
    const yLimit = parseFloat(panel.style.getPropertyValue('--vq-pick-shift'))
    const start = catchPicker(panel)
    rest(panel)
    paint(panel,start)
    panel.setAttribute('data-grab', '')
    drag = { id: event.pointerId, x: event.clientX, y: event.clientY, start, time: event.timeStamp,
      previous: event.clientY, speed: 0, distance: start.shift, active: false, yLimit, height }
    try {
      handle.setPointerCapture(event.pointerId)
    } catch {
      cancel()
    }
  }, { signal })
  handle.addEventListener('pointermove', event => {
    if (!drag || drag.id !== event.pointerId) return
    if (!drag.active) {
      const dx = Math.abs(event.clientX - drag.x)
      const dy = Math.abs(event.clientY - drag.y)
      const threshold = event.pointerType === 'touch' ? 6 : 3
      if (Math.max(dx, dy) < threshold) return
      if (dy <= dx * 1.25) {
        if (Math.max(dx, dy) >= threshold * 2) cancel()
        return
      }
      drag.active = true
    }
    sample(drag, event)
    follow(panel,drag)
  }, { signal })
  finishGrab(handle, panel, signal, () => drag, cancel, settle)
  return cancel
}

function finishGrab(handle: HTMLElement, panel: HTMLDialogElement, signal: AbortSignal,
  state: () => Drag | undefined, cancel: () => void, settle: (expanded: boolean, start: PickerPose) => void): void {
  function release(event:PointerEvent,abort:boolean) {
    const drag=state()
    if (!drag || drag.id!==event.pointerId) return
    if(!abort)sample(drag,event)
    const current=catchPicker(panel)
    cancel()
    // Project onto the actual distance between the two reachable stops.
    const range=2*drag.yLimit
    const reset=abort || !drag.active
    const expanded=reset ? panel.hasAttribute('data-full') : expandSheet(range-drag.distance,range,drag.speed)
    if(reset)drag.speed=0
    releaseCurve(panel,drag,expanded)
    settle(expanded,current)
  }
  handle.addEventListener('pointerup', event=>release(event,false), {signal})
  const lost=(event:PointerEvent)=>release(event,true)
  handle.addEventListener('pointercancel', lost, { signal })
  handle.addEventListener('lostpointercapture', lost, { signal })
  panel.addEventListener('close', cancel, { signal })
  signal.addEventListener('abort', cancel, { once: true })
  window.addEventListener('blur', cancel, { signal })
  document.addEventListener('visibilitychange', cancel, { signal })
}
