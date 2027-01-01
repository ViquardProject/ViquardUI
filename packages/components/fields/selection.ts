import { motionPlan } from '../../dom/transitions.js'
import { glassAllowed, interruption } from '../../dom/preferences.js'
import { dragStrain } from '../../dom/strain.js'
import { rubber } from '../../core/elastic.js'
import { filteredSpeed, spring } from '../../core/adjust-motion.js'
import { selectRadio } from './model.js'
import { illuminate, travel } from './motion.js'

type Box=Pick<DOMRect,'left'|'top'|'height'|'width'>
type Point={button:HTMLButtonElement,box:Box}
type Gesture={
  begin:(item:Point,e:PointerEvent)=>number|undefined
  move:(item:Point,x:number)=>void
  cancel:()=>void
}
const center=(b:Box)=>b.left+b.width/2
const shape=(b:HTMLButtonElement)=>(b.querySelector('i') ?? b).getBoundingClientRect()

function hitTarget(points:Point[],row:HTMLElement,source:Element,x:number,y:number) {
  const hit=points.find(p=>p.button.contains(source))
  if(hit || !points.length)return hit
  const lens=row.querySelector('.vf-lens')?.getBoundingClientRect()
  if(lens && x>=lens.left && x<=lens.right && y>=lens.top && y<=lens.bottom){
    const distance=({box}:Point)=>Math.hypot(center(box)-x,box.top+box.height/2-y)
    return points.reduce((a,b)=>distance(a)<distance(b)?a:b)
  }
  return undefined
}

function previewX(points:Point[],x:number,width:number,touch:boolean) {
  const first=center(points[0]!.box),last=center(points[points.length-1]!.box)
  const bounded=Math.min(Math.max(first,last),Math.max(Math.min(first,last),x))
  return touch ? bounded+rubber(x-bounded,Math.min(11,width*.22),.49) : bounded
}

/** 捕获起始按钮，保留原生点按和键盘激活。换行时横拖只在起始行内选择。 */
function scrub(row:HTMLElement,signal:AbortSignal,g:Gesture) {
  let id=-1,start=0,anchor=0,points:Point[]=[],origin:Point,active:Point,drag=false,suppress=false
  function end() {
    const pointer=id
    id=-1
    if(origin.button.hasPointerCapture(pointer)) origin.button.releasePointerCapture(pointer)
    delete row.dataset.vfScrub
  }
  function cancel(){
    if(id<0) return
    end()
    suppress=true
    g.cancel()
  }
  row.addEventListener('pointerdown',e=>{
    if(id>=0 || e.button!==0 || !e.isPrimary || !(e.target instanceof Element)) return
    suppress=false
    points=Array.from(row.querySelectorAll<HTMLButtonElement>('button:enabled'),button=>({button,box:shape(button)}))
    const hit=hitTarget(points,row,e.target,e.clientX,e.clientY)
    if(!hit) return
    points=points.filter(p=>Math.abs(p.box.top-hit.box.top)<=4)
    id=e.pointerId
    active=origin=hit
    start=e.clientX;drag=false
    hit.button.setPointerCapture(id)
    row.dataset.vfScrub=''
    anchor=g.begin(hit,e)??center(hit.box)
  },{signal})
  function sample(e:PointerEvent) {
    if(e.pointerId!==id) return
    if(Math.abs(e.clientY-origin.box.top-origin.box.height/2)>origin.box.height+8) return cancel()
    if(!drag && Math.abs(e.clientX-start)<4) return
    drag=true
    const x=e.clientX-start+anchor
    active=points.reduce((a,b)=>Math.abs(x-center(b.box))<Math.abs(x-center(a.box))?b:a)
    if(e.type==='pointermove') g.move(active,previewX(points,x,origin.box.width,e.pointerType==='touch'))
  }
  row.addEventListener('pointermove',sample,{signal})
  row.addEventListener('pointerup',e=>{
    // 合并移动事件后，最后一个坐标可能只随抬手送达。
    sample(e)
    if(e.pointerId!==id) return
    end()
    if(!drag) return g.cancel()
    suppress=true
    active.button.focus({preventScroll:true})
    active.button.click()
  },{signal})
  row.addEventListener('click',e=>{
    if(suppress && e.detail!==0){e.preventDefault();e.stopImmediatePropagation();suppress=false}
  },{capture:true,signal})
  for(const type of ['pointercancel','lostpointercapture'] as const) {
    row.addEventListener(type,e=>{if(e.pointerId===id) cancel()},{signal})
  }
  row.addEventListener('keydown',e=>{if(e.key==='Escape' && id>=0){e.preventDefault();cancel()}},{signal})
  window.addEventListener('blur',cancel,{signal})
  window.addEventListener('resize',cancel,{signal})
  signal.addEventListener('abort',cancel,{once:true})
}

// Pressure changes the glass only. The labels, native targets and form
// value remain at rest until release, even after a reversal.
function directGlass(node:HTMLElement,signal:AbortSignal) {
  let left=0,last=0,when=0,speed=0,lift:Animation|undefined
  let origin=0,span=1
  const strain=dragStrain(node,signal,xx=>{
    const v=Math.tanh(speed/580)*Math.min(1,Math.max(0,(xx-1)*20))
    const local=Math.max(0,Math.min(1,(last-origin)/span))
    node.style.setProperty('--vf-contact',(19+local*62+v*12).toFixed(1)+'%')
    node.style.setProperty('--vf-speed',v.toFixed(3))
  })
  function reset() {
    lift?.cancel()
    lift=undefined
    strain.clear()
    node.style.removeProperty('scale')
    node.style.removeProperty('--vf-speed')
    delete node.dataset.tactile
  }
  function press(box:Box,x:number,prior?:Box) {
    const rect=node.parentElement!.getBoundingClientRect()
    origin=rect.left
    span=rect.width||1
    left=parseFloat(node.style.left)-x
    when=performance.now()
    speed=0
    last=x
    strain.start(x,0)
    node.dataset.tactile=''
    const scale=prior ? prior.width/box.width+' '+prior.height/box.height : '1 1'
    const spread=Math.min(.086,4.4/box.width)
    node.style.scale=(1+spread)+' 1.106'
    lift=node.animate([{scale,easing:'cubic-bezier(.28,0,.24,1)'},
      {scale:(1+1.26*spread)+' 1.139',offset:.59,easing:'cubic-bezier(.25,0,.43,1)'},
      {scale:node.style.scale}],{duration:222})
  }
  function move(x:number) {
    const now=performance.now()
    speed=filteredSpeed(speed,x-last,Math.max(1,now-when))
    when=now
    last=x
    node.style.left=left+x+'px'
    strain.move(x,0)
  }
  return {press,move,reset,velocity:()=>speed*Math.exp(-Math.max(0,performance.now()-when)/42)}
}

// Use the measured release speed for a short, slightly underdamped return.
// A fast flick should not reach a second option after the value committed.
function returnFrames(dx:number,dy:number,sx:number,sy:number,speed:number) {
  const v=180*Math.tanh(speed/180)
  return Array.from({length:21},(_,i)=>{
    const t=i*16
    const d=i===20?0:spring(1,0,0,t,28,.81).x
    const travel=i===20?0:spring(dx,v,0,t,28,.81).x
    const grow=i===20?0:spring(1,0,0,t,34,.65).x
    return {translate:travel+'px '+dy*d+'px',scale:(1+(sx-1)*grow)+' '+(1+(sy-1)*grow)}
  })
}

function landing(node:HTMLElement,dx:number,dy:number,sx:number,sy:number,duration:number) {
  const length=Math.max(1,Math.hypot(dx,dy)),stretch=Math.min(.175,length/750)
  const pose=(u:number,k:number)=>{
    const gain=k*stretch
    const tx=gain*(Math.abs(dx)-.38*Math.abs(dy))/length
    const ty=gain*(Math.abs(dy)-.38*Math.abs(dx))/length
    return {offset:u,translate:dx*(1-u)+'px '+dy*(1-u)+'px',
      scale:(1+(sx-1)*(1-u)+tx)+' '+(1+(sy-1)*(1-u)+ty)}
  }
  return node.animate([pose(0,0),pose(.39,1),pose(.85,.28),pose(1,0)],{duration,easing:travel})
}

function positionLens(row:HTMLElement,node:HTMLElement,end:Box,x:number,area:Box) {
  const left=x-area.left+row.scrollLeft-end.width/2
  const top=end.top-area.top+row.scrollTop
  node.style.left=left+'px'
  node.style.top=top+'px'
  node.style.width=end.width+'px'
  node.style.height=end.height+'px'
  node.style.setProperty('--vf-contact',Math.round(20+60*(x-area.left)/area.width)+'%')
}

function lens(row:HTMLElement,signal:AbortSignal) {
  const node=document.createElement('i')
  node.className='vf-lens'
  const glass=directGlass(node,signal)
  node.setAttribute('aria-hidden','true')
  let run:Animation|undefined,release:(()=>void)|undefined
  function clear() {
    run?.cancel()
    glass.reset()
    release?.()
    run=release=undefined
    guard.disconnect()
    node.remove()
    delete row.dataset.vfSlide
  }
  const guard=interruption(clear,glassAllowed)
  signal.addEventListener('abort',clear,{once:true})
  function place(end:Box,x=center(end),landing=false,area=row.getBoundingClientRect()) {
    if(signal.aborted || !glassAllowed() || !end.width || !end.height) return false
    run?.cancel()
    run=undefined
    node.toggleAttribute('data-landing',landing)
    positionLens(row,node,end,x,area)
    if(!node.parentElement){
      release?.()
      row.append(node)
      row.dataset.vfSlide=''
      guard.start()
      release=illuminate(node)
    }
    return true
  }
  function settle(from:Box|undefined,to:Box|undefined){
    if(!from || !to || !node.animate) return clear()
    const dx=center(from)-center(to),dy=from.top-to.top+(from.height-to.height)*.5
    const held=node.hasAttribute('data-tactile'),v=glass.velocity()
    const area=row.getBoundingClientRect()
    const plan=held?undefined:motionPlan('selection',from,to,area)
    if(held)glass.reset()
    if(plan?.mode==='still' || !place(to,center(to),true,area))return clear()
    const sx=from.width/to.width,sy=from.height/to.height
    // 跨行时在终点淡入，保留可立即接手拖动的高光，避免斜穿其他选项。
    if(plan?.mode==='fade') run=node.animate([{opacity:0},{}],{duration:plan.duration})
    else run=plan?landing(node,dx,dy,sx,sy,plan.duration):node.animate(returnFrames(dx,dy,sx,sy,v),{duration:320})
    const active=run
    void run.finished.then(()=>{if(run===active) clear()},()=>{})
  }
  function grab(box:Box,x:number,prior?:Box) {
    if(place(box,x,true))glass.press(box,x,prior)
  }
  function follow(box:Box,x:number) {
    if(!node.hasAttribute('data-tactile'))grab(box,x)
    else glass.move(x)
  }
  return {settle,clear,grab,follow,held:()=>node.hasAttribute('data-tactile'),current:()=>node.parentElement?node.getBoundingClientRect():undefined}
}

export function selectLens(row:HTMLElement,signal:AbortSignal,draggable=false,preview?:(item?:HTMLButtonElement)=>void) {
  const layer=lens(row,signal)
  const active=()=>row.querySelector<HTMLButtonElement>('[aria-checked=true]')
  if(draggable) scrub(row,signal,{
    begin({button,box},event) {
      preview?.(button)
      const prior=layer.current()
      const hit=prior&&Math.abs(event.clientX-center(prior))<=prior.width/2+4 &&
        Math.abs(event.clientY-prior.top-prior.height/2)<=prior.height/2+4
      if(hit||(!prior&&button===active())){
        const x=hit?center(prior):center(box)
        layer.grab(box,x,prior)
        return x
      }
      return undefined
    },
    move({button,box},x) {
      preview?.(button)
      layer.follow(box,x)
    },
    cancel(){
      preview?.()
      const target=active()
      layer.settle(layer.current(),target?shape(target):undefined)
    }
  })
  return (index:number,animate=true,replace?:()=>void)=>{
    const prior=active()
    const moving=layer.current()
    const origin=moving ?? (animate && prior && !replace ? shape(prior) : undefined)
    if(replace) {
      layer.clear()
      replace()
    }
    selectRadio(row,index)
    const target=active()
    if(!animate || !target) return layer.clear()
    if(prior!==target || layer.held()) layer.settle(origin,shape(target))
  }
}
