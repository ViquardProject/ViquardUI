import { motionPlan } from '../../dom/transitions.js'
import { revealCurve } from '../../tokens/timing.js'
import { motionAllowed, watchMotion } from '../../dom/preferences.js'

const playing = new WeakMap<Element, Animation>()
export function stop(el:Element) { playing.get(el)?.cancel(); playing.delete(el) }
export function play(el:Element, signal:AbortSignal, frames:Keyframe[], ms:number, easing:string) {
  stop(el)
  if (signal.aborted || !motionAllowed() || !el.animate) return
  const effect=el.animate(frames,{duration:ms,easing})
  playing.set(el,effect)
  const cancel=()=>effect.cancel()
  signal.addEventListener('abort',cancel,{once:true})
  const clear=()=>{
    signal.removeEventListener('abort',cancel)
    if(playing.get(el)===effect)playing.delete(el)
  }
  void effect.finished.then(clear,clear)
  watchMotion(effect)
  return effect
}

export function reveal(el:Element,signal:AbortSignal,dx=0,dy=5) {
  if(!motionAllowed())return
  const current=playing.has(el)?getComputedStyle(el):null
  const start={transform:current?.transform??`translate(${dx}px,${dy}px)`,opacity:current?.opacity??.35}
  play(el,signal,[start,{transform:'none',opacity:1}],186,'cubic-bezier(.23,.62,.28,1)')
}

// Read the old marker before changing selection, including its interrupted
// transform. The destination keeps its real hit area throughout the move.
export function select(items:HTMLElement[], index:number, signal:AbortSignal) {
  const previous=items.findIndex(item=>item.getAttribute('aria-pressed')==='true')
  if(previous===index)return false
  const before=items[previous]?.querySelector('.vc-selection')
  const from=before&&motionAllowed()?before.getBoundingClientRect():null
  const opacity=before&&playing.has(before)?Number(getComputedStyle(before).opacity):1
  if(before)stop(before)
  items[previous]?.setAttribute('aria-pressed','false')
  const next=items[index]
  if(!next)return true
  next.setAttribute('aria-pressed','true')
  const marker=next.querySelector('.vc-selection')!
  // Each folder clips its own rows. A travelling marker crossing that
  // boundary would disappear, then sweep over the next folder's heading.
  if(!motionAllowed())return true
  const different=!!before&&before.closest('details')!==next.closest('details')
  const to=marker.getBoundingClientRect()
  const clip=next.closest('.vc-directory')??next.parentElement
  const plan=motionPlan('selection',different?null:from,to,clip?.getBoundingClientRect())
  if(!from||plan.mode!=='move') {
    if(plan.mode==='fade')play(marker,signal,[{opacity:.62},{opacity:1}],plan.duration,revealCurve)
    return true
  }
  const x=from.left-to.left,y=from.top-to.top
  const length=Math.hypot(x,y),lateral=Math.abs(x)>Math.abs(y)
  const pose=(u:number,extension=0)=>{
    const gain=Math.min(.065,length/1400)*extension
    const w=1+(from.width/to.width-1)*(1-u),h=1+(from.height/to.height-1)*(1-u)
    const sx=w+(lateral?gain:-gain*.34),sy=h+(lateral?-gain*.34:gain)
    const tx=x*(1-u)+(w-sx)*to.width*.5,ty=y*(1-u)+(h-sy)*to.height*.5
    const radius=Math.min(to.height*sy/2,22+extension*8)
    return {offset:u,opacity:opacity+(1-opacity)*u,transform:`translate(${tx}px,${ty}px) scale(${sx},${sy})`,
      borderRadius:`${radius/sx}px / ${radius/sy}px`}
  }
  // Normalized short-tap travel in tests/fixtures/switch-motion.json,
  // from the 70ms release marker to 278ms. Time follows local distance.
  play(marker,signal,[pose(0),pose(.46,1),pose(.8,.48),pose(1)],plan.duration,'cubic-bezier(.32,0,.495,1)')
  return true
}

export function navigate(items:HTMLElement[],signal:AbortSignal,vertical=false) {
  items.forEach((item,i)=>item.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||e.shiftKey)return
    const stacked=vertical||getComputedStyle(item.parentElement!).flexDirection==='column'
    const rtl=!stacked&&getComputedStyle(item).direction==='rtl'
    const forward=stacked?'ArrowDown':rtl?'ArrowLeft':'ArrowRight'
    const backward=stacked?'ArrowUp':rtl?'ArrowRight':'ArrowLeft'
    const n=items.length
    const j=e.key===forward?(i+1)%n:e.key===backward?(i+n-1)%n:
      e.key==='Home'?0:e.key==='End'?n-1:-1
    if(j<0)return
    e.preventDefault()
    items[j]!.focus({preventScroll:true})
    items[j]!.click()
  },{signal}))
}
