import { rimCurve, seatCurve, contactCurve } from '../../tokens/timing.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { glassAllowed, watchSystem } from '../../dom/preferences.js'
import { localPixels } from '../../tokens/budget.js'
import { backdropLens } from './facet.js'

// Select the outer material only once. Composite controls keep their original
// semantics and caret, keyboard routing, pointer capture, stacking and geometry.
const shellSelector = /* @__PURE__ */ [
  '.vq-crystal,[data-vq-shell],[data-vq-rim]',
  '.vq-btn:not(.vq-nav-list *,.vq-union *)','.vq-chip','.vq-step','.vq-checks label',
  '.vq-field','.vq-color','.vq-select','.vq-search-field','.vq-nav-search form','.vq-toolgroup',
  '.vq-tools > button','.vq-nav-rail','.vq-nav-split [data-dock]','.vq-nav-list li',
  '.vq-nav-route .vq-nav-scroll','.vq-playing','.vq-nav-table thead','.vq-table thead',
  '.vq-calendar-open','.vq-drop','.vq-meter-track','.vq-notice','.vq-data-list label',
  '.vq-pages','.vq-format','.vq-split > div','.vq-order li','.vq-local-time',
  '.vq-choice-host > button','[data-vq-pane]','.vq-choices','.vq-calendar','.vq-nav-confirm',
  '.vq-action:not(.vq-union *,.vq-toolgroup *,.vq-tools *,.vq-playing *,.vq-nav-menu *,.vq-format *)'
].join(',')

type Target = {el:HTMLElement, rect:DOMRect, release:(()=>void)|undefined, x:number, y:number, time:number, vx:number, vy:number, strength?:number, glow?:Animation}
const clip = (n: number) => Math.min(1,Math.max(0,n))

// The point of contact follows input immediately. Only the amplitude of
// the reflection eases, independently of pointer coordinates or the value.
function reflect(target:Target,to:number) {
  if (target.strength===to) return
  const el=target.el, key='--vq-spec-strength'
  const from=target.strength===undefined ? (to>.28 ? .24 : .08) :
    parseFloat(getComputedStyle(el).getPropertyValue(key)) || 0
  target.glow?.cancel()
  const down=to>.28, release=target.strength===.46
  target.strength=to
  el.style.setProperty(key,String(to))
  if(el.animate && 'registerProperty' in CSS) {
    target.glow=el.animate([{[key]:from},{[key]:to}],{
      duration:down ? 174 : release ? 194 : 104,
      easing:down ? rimCurve : release ? seatCurve : contactCurve
    })
  }
  return target.glow
}

function aim(target: Target,point: PointerEvent) {
  const {el,rect:b} = target
  const duration = Math.max(8,point.timeStamp-target.time)
  const a = 1-Math.exp(-duration/52)
  target.vx += a*((point.clientX-target.x)/duration-target.vx)
  target.vy += a*((point.clientY-target.y)/duration-target.vy)
  target.x = point.clientX
  target.y = point.clientY
  target.time = point.timeStamp
  const u = clip((point.clientX-b.left)/b.width)
  const v = clip((point.clientY-b.top)/b.height)
  // A broad response under the finger, a shorter moving strip on the facing
  // edge, and a dimmer return on the opposite edge. No page contents read.
  const x = clip(.13+.74*u+.105*Math.tanh(target.vx*.86))
  const y = clip(.13+.74*v+.105*Math.tanh(target.vy*.86))
  el.style.setProperty('--vq-ray-x',(100*x).toFixed(1)+'%')
  el.style.setProperty('--vq-ray-y',(100*y).toFixed(1)+'%')
  reflect(target,point.buttons ? .46 : .28)
}

function attach(el:HTMLElement,p:PointerEvent): Target | undefined {
  const rect = el.getBoundingClientRect()
  if (!rect.width || !rect.height) return
  const cost = (rect.width+20)*(rect.height+20)*devicePixelRatio**2
  // Menus, scrolling chrome and nav lenses have their own image source.
  const mapped = !el.style.getPropertyValue('--vq-ray-image') &&
    cost <= localPixels.highlight && rect.width*rect.height <= 48000 &&
    (p.buttons || !el.matches('.vq-chip')) &&
    !el.matches('[data-vq-pane],.vq-nav-rail,.vq-playing,thead,.vq-nav-scroll,.vq-calendar,.vq-choices')
  const release = mapped ? backdropLens(el,rect) : undefined
  el.setAttribute('data-vq-shine',release ? 'bevel' : 'light')
  return {el,rect,release,x:p.clientX,y:p.clientY,time:p.timeStamp,vx:0,vy:0}
}

function clearSurface(light:Target) {
  light.glow?.cancel()
  light.release?.()
  light.el.removeAttribute('data-vq-shine')
  for (const key of ['--vq-ray-x','--vq-ray-y','--vq-spec-strength']) light.el.style.removeProperty(key)
}

function releaseSurface(held:Target) {
  if (held.release && held.el.matches('.vq-chip')) {
    held.release()
    held.release=undefined
    held.el.dataset.vqShine='light'
  }
  return reflect(held,0)
}

function surfaceAt(root: HTMLElement, target: Element, contact?: HTMLElement) {
  if (document.documentElement.dataset.tier === 'L0') return
  const next = contact ?? target.closest<HTMLElement>(shellSelector)
  if (!next || !root.contains(next) || !glassAllowed() || next.closest(':disabled,[aria-disabled=true],[inert]')) return
  return next
}

export function radiance(root:HTMLElement,signal:AbortSignal) {
  let light: Target | undefined, contact:HTMLElement | undefined, pending=0, scrolled=false
  let point:PointerEvent | undefined, over:HTMLElement | undefined
  function clear() {
    if (light) clearSurface(light)
    light=undefined
  }
  function stop(event?: Event) {
    // A scroll notification can follow a fresh hover, even with a newer
    // timestamp. Check the actual hit once per frame after scrolling.
    if (event?.type==='scroll' && point?.pointerType==='mouse' && !point.buttons) {
      scrolled=true
      pending ||= requestFrame(draw)
      return
    }
    scrolled=false
    cancelFrame(pending)
    pending=0
    point=contact=over=undefined
    clear()
  }
  function draw() {
    pending=0
    if (!over?.isConnected || !point || !glassAllowed()) return stop()
    if (scrolled) {
      scrolled=false
      if (!over.contains(document.elementFromPoint(point.clientX,point.clientY))) return stop()
      if (light?.el===over) light.rect=over.getBoundingClientRect()
    }
    if (light?.el!==over) clear()
    light ??= attach(over,point)
    // Dark surfaces keep their refraction map without a pointer light.
    if (light && document.documentElement.dataset.theme!=='dark') aim(light,point)
  }
  function sample(e:PointerEvent) {
    if (!e.isPrimary || !(e.target instanceof Element)) return
    const next = surfaceAt(root, e.target, contact)
    if (!next) return stop()
    if (e.type==='pointerdown') {
      // Only the captured chip owns the displacement map during lift.
      if (light?.el===next && next.matches('.vq-chip')) clear()
      contact=next
    }
    over = next
    point = e
    pending ||= requestFrame(draw)
  }
  function up(e:PointerEvent) {
    if (!e.isPrimary || !contact) return
    contact=undefined
    cancelFrame(pending)
    pending=0
    if (!light || light.el!==over || !glassAllowed() || document.documentElement.dataset.theme==='dark') return stop()
    const held=light
    const fade=releaseSurface(held)
    if(!fade) return stop()
    fade.onfinish=()=>{ if (held===light && held.strength===0) stop() }
  }
  bind(root,signal,sample,stop,up)
}

function bind(root:HTMLElement,signal:AbortSignal,sample:(e:PointerEvent)=>void,stop:()=>void,up:(e:PointerEvent)=>void) {
  const options = {signal,passive:true,capture:true}
  for (const name of ['pointermove','pointerdown'] as const) root.addEventListener(name,sample,options)
  window.addEventListener('pointerup',up,options)
  window.addEventListener('lostpointercapture',e=>{if(e.buttons)stop()},options)
  for (const name of ['pointercancel','scroll']) {
    window.addEventListener(name,stop,options)
  }
  for (const name of ['resize','blur','pagehide']) window.addEventListener(name,stop,{signal})
  root.addEventListener('pointerleave',stop,{signal})
  document.addEventListener('visibilitychange',stop,{signal})
  watchSystem(stop,signal)
  const observer = new MutationObserver(stop)
  observer.observe(document.documentElement,{attributeFilter:['data-tier','data-solid','data-motion','data-contrast','data-theme']})
  signal.addEventListener('abort',()=>{observer.disconnect();stop()},{once:true})
}
