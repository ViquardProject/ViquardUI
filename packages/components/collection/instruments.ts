import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { motionAllowed, watchPreferences } from '../../dom/preferences.js'
import { word } from '../shared/copy.js'
import { lift, progress } from './lift.js'
import { photoLens } from './photo.js'
import { axisLabels, comparisonLabels } from './labels.js'

export interface CollectionBinding { beforeImage?:string; afterImage?:string }
const clamp=(x:number,max=1)=>Math.max(0,Math.min(max,x))
const rad=Math.PI/180

function artwork(frame:HTMLElement,input:HTMLInputElement,signal:AbortSignal,opts:CollectionBinding) {
  const [after,before]=frame.querySelectorAll('img')
  if(!after||!before)return
  if(opts.afterImage)after.src=opts.afterImage
  const source=opts.beforeImage??opts.afterImage
  if(source)before.src=source
  before.toggleAttribute('data-muted',!opts.beforeImage)
  return photoLens(frame,input,signal)
}

function display(frame:HTMLElement,input:HTMLInputElement,kind:string,signal:AbortSignal) {
  const ticks=Array.from(frame.parentElement!.querySelectorAll<HTMLElement>('.vc-years span'))
  const dot=frame.querySelector('i')!, output=frame.parentElement!.querySelector('output')
  const labels=kind==='chart'?axisLabels(ticks,signal):kind==='compare'?comparisonLabels(frame,signal):undefined
  const [before,after]=Array.from(frame.querySelectorAll('span'),el=>el.textContent??'')
  const height=(n:number)=>Number(ticks[n]?.dataset.y??50)
  function chartY(n:number) {
    const index=Math.floor(n),top=height(index)
    return top+(height(index+1)-top)*(n-index)
  }
  function paint(n:number) {
    if(kind==='dial')frame.style.setProperty('--angle',n*2.7-135+'deg')
    else if(kind==='compare')frame.style.setProperty('--cut',n+'%')
    else{
      dot.style.left=100*n/(ticks.length-1)+'%'
      dot.style.top=chartY(n)+'%'
    }
  }
  function announce() {
    const n=input.valueAsNumber
    let label=String(n)
    if(kind==='chart'){
      const tick=ticks[n]!, value=tick.dataset.val!
      label=word(frame,'point',{label:tick.textContent!,value},value)
      ticks.forEach((t,i)=>t.toggleAttribute('data-active',n===i))
    }else if(kind==='compare')label=word(frame,'ratio',{value:n,rest:100-n,before:before!,after:after!},label)
    labels?.(n)
    if(output)output.textContent=label
    input.setAttribute('aria-valuetext',kind==='dial'?word(frame,'ratio',{value:n},label):label)
  }
  return {paint,announce,chartY}
}

// A direct hit on the dial selects its angle. Subsequent samples integrate
// signed angular deltas across the ±180° seam, never crossing from 100 to 0.
function trajectory(kind:string,bounds:DOMRect,initial:number,e:PointerEvent,max:number,chartY:(n:number)=>number) {
  const {left,top,width:w,height:h}=bounds
  const start=initial/max*w, center=Math.max(21,Math.min(w-21,start))
  const x0=e.clientX-left, y0=e.clientY-top-h/2
  const touch=e.pointerType==='touch'
  const held=kind==='compare'?Math.hypot(x0-center,y0)<25:
    touch&&kind==='chart'&&Math.hypot(x0-start,y0-(chartY(initial)/100-.5)*h)<22
  const grip=held?x0-start:0
  let previous:number|undefined,angle=initial*2.7-135
  if(touch&&kind==='dial'){
    const delta=Math.atan2(x0-w/2,-y0)/rad
    if(Math.abs(delta-angle)<26&&Math.hypot(x0-w/2,y0)>w*.23)previous=delta
  }
  return (p:PointerEvent)=>{
    const x=p.clientX-left,y=p.clientY-top-h/2
    if(kind!=='dial'){
      // Keep the actual contact offset. Fade it only in the last finger
      // width, so a broad grip cannot prevent reaching either endpoint.
      const left=Math.min(x0,touch?26:w),right=Math.min(w-x0,touch?26:w)
      const offset=grip>0?grip*clamp(x/Math.max(left,.01)):grip<0?grip*clamp((w-x)/Math.max(right,.01)):0
      return clamp((x-offset)/w)*max
    }
    const u=x-w/2
    if(Math.hypot(u,y)<w*.12){previous=undefined;return clamp((angle+135)/2.7,100)}
    const next=Math.atan2(u,-y)/rad
    const delta=previous===undefined?0:(next-previous+540)%360-180
    if(previous===undefined||Math.abs(delta)>145){
      if(Math.abs(next)<=135)angle=next
      else if(Math.abs(next)<175)angle=135*Math.sign(next)
    }else{
      angle=clamp(angle+delta+225,450)-225
    }
    previous=next
    return clamp((angle+135)/2.7,100)
  }
}

function location(kind:string,n:number,max:number,b:DOMRect,chartY:(v:number)=>number) {
  if(kind==='dial'){
    const theta=(n*2.7-135)*rad
    return {x:Math.sin(theta)*b.width*.38,y:-Math.cos(theta)*b.height*.38}
  }
  return {x:(n/max-.5)*b.width,y:(chartY(n)/100-.5)*b.height}
}

function guard(input:HTMLInputElement,signal:AbortSignal,active:()=>boolean,cancel:()=>void) {
  input.addEventListener('keydown',e=>{
    if(!active())return
    if(e.key==='Escape')cancel()
    if(e.key!=='Tab')e.preventDefault()
  },{signal})
  for(const name of ['blur','pagehide','resize'])window.addEventListener(name,cancel,{signal})
  input.addEventListener('blur',cancel,{signal})
  document.addEventListener('visibilitychange',()=>{if(document.hidden)cancel()},{signal})
  signal.addEventListener('abort',cancel,{once:true})
}

// A native range performs a second horizontal scrub on touch even
// after preventDefault on pointerdown. Route the physical contact via
// the frame and leave the real input in charge of focus and semantics.
function track(input:HTMLInputElement,signal:AbortSignal) {
  const surface=input.parentElement!
  surface.setAttribute('data-vc-bound','')
  signal.addEventListener('abort',()=>surface.removeAttribute('data-vc-bound'),{once:true})
  return surface
}

function gestures(input:HTMLInputElement,kind:string,signal:AbortSignal,read:()=>number,
  fluid:ReturnType<typeof lift>,view:ReturnType<typeof display>,render:(n:number,animate?:boolean)=>void) {
  const max=Number(input.max),surface=track(input,signal)
  let touch=false,restoring=false
  let pointer=-1, original='',bounds:DOMRect,path:ReturnType<typeof trajectory>,position=0
  function move(e:PointerEvent) {
    if(e.pointerId!==pointer)return
    const n=path(e)
    const from=location(kind,position,max,bounds,view.chartY),to=location(kind,n,max,bounds,view.chartY)
    const y=kind==='compare'?2*clamp((e.clientY-bounds.top)/bounds.height)-1:to.y*2/bounds.height
    fluid.aim(to.x*2/bounds.width,y,to.x-from.x,to.y-from.y)
    position=n
    render(n)
    if(input.valueAsNumber===Math.round(n))return
    input.value=String(Math.round(n))
    input.dispatchEvent(new Event('input',{bubbles:true}))
  }
  surface.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||input.disabled||pointer!==-1)return
    e.preventDefault()
    bounds=input.getBoundingClientRect()
    if(!bounds.width||!bounds.height)return
    original=input.value
    touch=e.pointerType==='touch'
    position=read()
    path=trajectory(kind,bounds,position,e,max,view.chartY)
    input.focus({preventScroll:true})
    try{surface.setPointerCapture(e.pointerId)}catch{return}
    pointer=e.pointerId
    fluid.engage(true)
    move(e)
  },{signal})
  function finish(commit=false) {
    if(pointer===-1)return
    const id=pointer
    pointer=-1
    if(surface.hasPointerCapture(id))surface.releasePointerCapture(id)
    if(commit||touch)fluid.engage(false)
    else fluid.clear()
    const changed=input.value!==original
    if(!commit)input.value=original
    render(input.valueAsNumber,touch||commit&&kind==='chart')
    if(signal.aborted){view.announce();return}
    restoring=!commit
    if(changed)input.dispatchEvent(new Event(commit?'change':'input',{bubbles:true}))
    restoring=false
  }
  const cancel=()=>finish()
  surface.addEventListener('pointermove',move,{signal})
  surface.addEventListener('pointerup',e=>{if(e.pointerId===pointer){move(e);finish(true)}},{signal})
  for(const name of ['lostpointercapture','pointercancel'] as const)
    surface.addEventListener(name,e=>{if(e.pointerId===pointer)cancel()},{signal})
  guard(input,signal,()=>pointer!==-1,cancel)
  return ()=>pointer!==-1||restoring
}

export function instrument(el:HTMLElement,signal:AbortSignal,opts:CollectionBinding,change:(value:string)=>void) {
  const input=el.querySelector('input')!,kind=el.dataset.collection!, frame=input.parentElement!
  const photo=kind==='compare'?artwork(frame,input,signal,opts):undefined
  const lens=frame.querySelector<HTMLElement>('.vq-crystal')!
  const fluid=lift(lens,kind,signal,photo?.shape)
  const view=display(frame,input,kind,signal)
  let position=input.valueAsNumber,pending=0
  function place(n:number) {
    position=n
    view.paint(n)
    photo?.move(n)
  }
  function render(n:number,animate=false) {
    cancelFrame(pending)
    pending=0
    if(!animate||!motionAllowed()||signal.aborted||position===n)return place(n)
    const from=position, start=performance.now()
    const duration=135+110*Math.sqrt(Math.abs(n-from)/Number(input.max))
    function tick(time:number){
      pending=0
      if(time-start>=duration)return place(n)
      place(from+(n-from)*progress((time-start)/duration,.32,.495))
      pending=requestFrame(tick)
    }
    pending=requestFrame(tick)
  }
  const dragging=gestures(input,kind,signal,()=>position,fluid,view,render)
  view.announce()
  place(position)
  input.addEventListener('input',()=>{
    view.announce()
    if(!dragging())render(input.valueAsNumber,kind!=='compare')
  },{signal})
  input.addEventListener('change',()=>change(input.value),{signal})
  watchPreferences(()=>{if(pending&&!motionAllowed())render(input.valueAsNumber)},signal)
  signal.addEventListener('abort',()=>render(input.valueAsNumber),{once:true})
}
