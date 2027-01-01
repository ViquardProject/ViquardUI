import { clamp } from '../../core/geometry.js'
import { rubber } from '../../core/elastic.js'
import { motionAllowed } from '../../dom/preferences.js'
import { word } from '../shared/copy.js'
import { morph, playback } from './motion.js'
import { emit, listen, part } from './model.js'

type Point = { x:number, y:number }
function point(e:PointerEvent):Point { return {x:e.clientX,y:e.clientY} }
function touch(points:Map<number,Point>) {
  const [a,b]=[...points.values()]
  if(!a) return {x:0,y:0,d:0}
  if(!b) return {...a,d:0}
  return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}
}

// Reverse from the displayed, resisted edge. Reapplying a nonlinear
// function to all the prior travel makes an image creep under a still pinch.
function edge(next:number,shown:number,limit:number,stretch:boolean) {
  if(!stretch||Math.abs(next)<=limit)return clamp(next,-limit,limit)
  const direction=Math.sign(next)
  const past=Math.min(18,Math.max(0,direction*shown-limit))
  const extra=Math.abs(next)-limit
  return extra<=past?next:direction*(limit+past+rubber(extra-past,18-past,.48))
}

function zoom(root:HTMLElement,dialog:HTMLDialogElement,view:HTMLElement,signal:AbortSignal) {
  const run=playback(signal)
  const img=part(view,'img')
  const plus=part<HTMLButtonElement>(dialog,'[data-in]')
  const minus=part<HTMLButtonElement>(dialog,'[data-out]')
  const output=part<HTMLOutputElement>(dialog,'output')
  let x=0,y=0,z=1
  function status() {
    const value=Math.round(z*100)
    const percent=word(root,'percent',{value},String(value))
    if(output.value!==percent) output.value=percent
    plus.disabled=z===5
    minus.disabled=z===1
    view.toggleAttribute('data-zoomed',z>1)
  }
  function freeze() {
    if(!run.active()) return
    const shown=new DOMMatrixReadOnly(getComputedStyle(img).transform)
    run.stop()
    x=shown.e
    y=shown.f
    z=shown.a
    img.style.transform=shown.toString()
    status()
  }
  function apply(level:number,dx=0,dy=0,anchor?:Point,animate=true,contact=false) {
    if(dialog.hasAttribute('data-leaving'))return
    const from=animate ? getComputedStyle(img).transform : ''
    run.stop()
    const rect=view.getBoundingClientRect()
    const ratio=clamp(level,1,5)/z
    const ax=anchor ? anchor.x-rect.left-rect.width/2:0
    const ay=anchor ? anchor.y-rect.top-rect.height/2:0
    z=clamp(level,1,5)
    const limitX=Math.max(0,(img.offsetWidth*z-rect.width)/2)
    const limitY=Math.max(0,(img.offsetHeight*z-rect.height)/2)
    const stretch=contact&&z>1&&motionAllowed()
    const px=x,py=y
    x=edge(ax+(x-ax)*ratio+dx,x,limitX,stretch)
    y=edge(ay+(y-ay)*ratio+dy,y,limitY,stretch)
    img.style.transform='translate('+x+'px,'+y+'px) scale('+z+')'
    if(animate&&(x!==px||y!==py||ratio!==1)) run.start(img,[{transform:from},{transform:img.style.transform}])
    status()
    if(ratio!==1) emit(root,'zoom',String(z))
  }
  return {apply,freeze,stop:run.stop,level:()=>z}
}

// The card crops to cover while the viewer fits the entire image. Correct
// that difference independently of the panel flight and the user's zoom.
function crop(root:HTMLElement,dialog:HTMLDialogElement,view:HTMLElement,signal:AbortSignal) {
  const card=part(root,'.vq-sf-postcard'),img=part(view,'img')
  const run=playback(signal)
  function fit(open:boolean){
    const w=card.clientWidth,h=card.clientHeight
    const iw=img.offsetWidth,ih=img.offsetHeight
    if(!w||!h||!iw||!ih)return
    const k=Math.max(w/iw,h/ih)
    const cover=k*view.clientWidth/w+' '+k*view.clientHeight/h
    const {scale,transform}=getComputedStyle(img)
    const from=open?{scale:cover}:{scale,transform}
    const to=open?{scale:'none'}:{scale:cover,transform:'none'}
    Object.assign(img.style,to)
    const entry=dialog.getAnimations().find(a=>a.id==='vq-morph')
    const progress=entry?.effect?.getComputedTiming().progress??1
    run.start(img,[from,to],{...morph,duration:open?220:Math.max(22,181*progress)})
  }
  function clear(){
    run.stop()
    img.style.removeProperty('scale')
  }
  dialog.addEventListener('close',()=>{if(!dialog.open)clear()},{signal})
  signal.addEventListener('abort',clear,{once:true})
  return {fit,clear}
}

export function viewer(root:HTMLElement,dialog:HTMLDialogElement,signal:AbortSignal) {
  const view=part(dialog,'[data-viewport]')
  const points=new Map<number,Point>()
  const {apply,level,freeze,stop}=zoom(root,dialog,view,signal)
  const framing=crop(root,dialog,view,signal)
  root.addEventListener('vq-surface-show',()=>{
    framing.clear()
    apply(1,0,0,undefined,false)
    framing.fit(true)
  },{signal})
  listen(dialog,'[data-fit]',signal,()=>apply(1))
  listen(dialog,'[data-in]',signal,()=>apply(level()+.5))
  listen(dialog,'[data-out]',signal,()=>apply(level()-.5))
  view.addEventListener('dblclick',e=>apply(level()>1?1:2.5,0,0,{x:e.clientX,y:e.clientY}),{signal})
  view.addEventListener('wheel',e=>{
    e.preventDefault()
    if(dialog.hasAttribute('data-leaving'))return
    freeze()
    const units=e.deltaMode===1?16:e.deltaMode===2?view.clientHeight:1
    apply(level()*Math.exp(-e.deltaY*units*.002),0,0,{x:e.clientX,y:e.clientY},false)
  },{signal,passive:false})
  dialog.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey) return
    const action={'+':[.5],'=':[.5],'-':[-.5],'0':[1-level()],ArrowLeft:[0,28],
      ArrowRight:[0,-28],ArrowUp:[0,0,28],ArrowDown:[0,0,-28]}[e.key]
    if(!action) return
    e.preventDefault()
    apply(level()+action[0]!,action[1],action[2])
  },{signal})
  view.addEventListener('pointerdown',e=>{
    if(e.button!==0||points.size>=2||dialog.hasAttribute('data-leaving')) return
    if(e.pointerType==='touch')freeze()
    points.set(e.pointerId,point(e))
    view.setPointerCapture(e.pointerId)
  },{signal})
  view.addEventListener('pointermove',e=>{
    if(!points.has(e.pointerId)) return
    const from=touch(points)
    points.set(e.pointerId,point(e))
    const to=touch(points)
    freeze()
    apply(level()*(from.d?to.d/from.d:1),to.x-from.x,to.y-from.y,from,false,e.pointerType==='touch')
  },{signal})
  for(const type of ['pointerup','pointercancel','lostpointercapture'] as const)
    view.addEventListener(type,e=>{
      if(points.delete(e.pointerId)&&!points.size&&e.pointerType==='touch')apply(level())
    },{signal})
  const release=()=>{
    for(const id of points.keys()) if(view.hasPointerCapture(id)) view.releasePointerCapture(id)
    points.clear()
  }
  dialog.addEventListener('vq-surface-hide',()=>{release();freeze();framing.fit(false)},{signal})
  dialog.addEventListener('close',()=>{ if(!dialog.open){release();stop()} },{signal})
  signal.addEventListener('abort',release,{once:true})
  // A rotation can leave both contacts alive in the old coordinate space.
  for(const type of ['resize','blur','pagehide']) window.addEventListener(type,()=>{
    if(!dialog.open||(!points.size&&type!=='resize'))return
    release();apply(level(),0,0,undefined,false)
  },{signal})
}
