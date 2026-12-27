import { dismiss } from './layer.js'
import { spring } from '../../core/adjust-motion.js'
import { rubber } from '../../core/elastic.js'
import { clamp } from '../../core/geometry.js'
import { motionAllowed } from '../../dom/preferences.js'
import { surface } from '../../dom/surface.js'
import { word } from '../shared/copy.js'
import { emit, part } from './model.js'
import { playback, trajectory, velocity } from './motion.js'

type Frame={ height:number, offset:number, radius:number }
const keyframe=({height,offset,radius}:Frame)=>({
  height:height+'px',translate:'0 '+offset+'px',
  borderTopLeftRadius:radius+'px',borderTopRightRadius:radius+'px'
})
function frame(modal:HTMLDialogElement) {
  // The dialog's outer morph owns transform. A detent only owns local
  // height and the vertical translate used for overdrag.
  const {height,translate,borderTopLeftRadius}=getComputedStyle(modal)
  return {height:parseFloat(height),offset:parseFloat(translate.split(' ')[1]??'0'),radius:parseFloat(borderTopLeftRadius)}
}

function waypoints(from:Frame,to:Frame,rate:number,over:boolean) {
  if(!over)return {frames:[keyframe(from),keyframe(to)],timing:trajectory(rate)}
  // A restrained return with a single small crossing at the upper detent.
  // Sample both corners on the same physical trajectory as the top edge.
  const timing={duration:352,easing:'linear'}
  const frames=Array.from({length:23},(_,i)=>{
    const t=i===22?1:spring(0,clamp(rate,-4,10),1,i*16,24,.77).x
    return keyframe({height:from.height+(to.height-from.height)*t,offset:0,
      radius:from.radius+(to.radius-from.radius)*t})
  })
  return {frames,timing}
}

function detents(root:HTMLElement,modal:HTMLDialogElement,signal:AbortSignal) {
  const tab=part<HTMLButtonElement>(modal,'[data-drag]')
  const more=part<HTMLButtonElement>(modal,'[data-expand]')
  const run=playback(signal)
  const expanded=()=>modal.hasAttribute('data-up')
  function clear() {
    run.stop()
    modal.removeAttribute('data-tracking')
    modal.style.removeProperty('height')
    modal.style.removeProperty('translate')
    modal.style.removeProperty('border-top-left-radius')
    modal.style.removeProperty('border-top-right-radius')
  }
  function set(on:boolean) {
    modal.toggleAttribute('data-up',on)
    tab.setAttribute('aria-expanded',String(on))
    more.textContent=word(root,on?'collapse':'expand',{},root.getAttribute('aria-label') ?? '')
  }
  function hold() {
    const start=frame(modal)
    run.stop()
    modal.setAttribute('data-tracking','')
    Object.assign(modal.style,keyframe(start))
    return start
  }
  function snap(on:boolean,speed=0,contact=false) {
    if(!modal.open||modal.hasAttribute('data-leaving')) return
    const changed=expanded()!==on
    const from=hold()
    clear()
    set(on)
    const end=frame(modal)
    const distance=end.height-from.height+from.offset
    if(Math.abs(distance)>.5||Math.abs(from.radius-end.radius)>.5) {
      modal.setAttribute('data-tracking','')
      surface(modal,modal.offsetWidth,Math.max(from.height,end.height))
      const rate=Math.abs(distance)>.5?-1000*speed/distance:0
      const {frames,timing}=waypoints(from,end,rate,contact&&on&&distance<-.5)
      run.start(modal,frames,timing,()=>{
        modal.removeAttribute('data-tracking')
        if(modal.open) surface(modal)
      })
    } else surface(modal)
    if(changed) emit(root,'resize',on?'expanded':'compact')
  }
  root.addEventListener('vq-surface-show',()=>{ clear(); set(false); part(modal,'ol').scrollTop=0 },{signal})
  modal.addEventListener('vq-surface-hide',()=>{if(run.active())hold()},{signal})
  modal.addEventListener('close',()=>{ if(!modal.open) clear() },{signal})
  signal.addEventListener('abort',clear,{once:true})
  return {tab,more,expanded,snap,hold}
}

// Resolve CSS detents once on grab. A content height or font setting can
// make the actual expanded card shorter than the screen's maximum height.
function limits(modal:HTMLDialogElement,start:Frame,touch:boolean) {
  const style=getComputedStyle(modal)
  const min=parseFloat(style.minHeight),max=parseFloat(style.maxHeight)
  if(!touch)return {min,max,top:max,radius:start.radius}
  const expanded=modal.hasAttribute('data-up')
  const list=part(modal,'ol'),offset=list.scrollTop
  modal.toggleAttribute('data-up',true)
  modal.style.height=modal.style.borderTopLeftRadius=modal.style.borderTopRightRadius=''
  const {height:top,radius}=frame(modal)
  modal.toggleAttribute('data-up',expanded)
  Object.assign(modal.style,keyframe(start))
  if(offset)list.scrollTop=offset
  return {min,max,top,radius}
}

// Follow the grip 1:1 within the detents. Resist extra upward travel
// without reviving an earlier finger's displacement on a re-grab.
function drag(modal:HTMLDialogElement,e:PointerEvent,start:Frame) {
  const touch=e.pointerType==='touch',speed=velocity(start.offset-start.height)
  const {min,max,top,radius}=limits(modal,start,touch)
  const room=Math.min(62,max-top),prior=Math.max(0,start.height-top)
  let moved=false
  function update(point:PointerEvent) {
    const dy=point.clientY-e.clientY
    if(!moved&&Math.abs(dy)>4) moved=true
    let rate=0
    if(moved) {
      const raw=start.height-start.offset-dy
      const offset=Math.max(0,min-raw)
      const bound=top+prior
      const height=raw>bound ? bound+rubber(raw-bound,room-prior) : Math.max(min,raw)
      const strain=touch&&motionAllowed()?clamp((height-top)/62):0
      rate=speed(offset-height)
      Object.assign(modal.style,keyframe({height,offset,radius:radius+13*strain}))
    }
    return {dy,rate}
  }
  return {id:e.pointerId,update,moved:()=>moved}
}

export function sheet(root:HTMLElement,modal:HTMLDialogElement,signal:AbortSignal) {
  const {tab,more,expanded,snap,hold}=detents(root,modal,signal)
  let current:ReturnType<typeof drag>|undefined, suppress=false
  function release() {
    if(!current) return
    const id=current.id
    suppress=current.moved()
    current=undefined
    if(tab.hasPointerCapture(id)) tab.releasePointerCapture(id)
  }
  function cancel() {
    if(!current) return
    release()
    snap(expanded())
  }
  tab.addEventListener('pointerdown',e=>{
    if(!e.isPrimary||e.button!==0||current||modal.hasAttribute('data-leaving')) return
    suppress=false
    current=drag(modal,e,hold())
    tab.setPointerCapture(e.pointerId)
  },{signal})
  tab.addEventListener('pointermove',e=>{
    if(current?.id===e.pointerId) current.update(e)
  },{signal})
  tab.addEventListener('pointerup',e=>{
    if(current?.id!==e.pointerId) return
    const {dy,rate}=current.update(e)
    release()
    const projection=dy+Math.max(-60,Math.min(60,rate*78))
    if(suppress&&!expanded()&&dy>32&&projection>76) dismiss(modal)
    else snap(suppress&&Math.abs(projection)>36?projection<0:expanded(),rate,e.pointerType==='touch')
  },{signal})
  for(const type of ['lostpointercapture','pointercancel'] as const)
    tab.addEventListener(type,e=>{ if(current?.id===e.pointerId) cancel() },{signal})
  tab.addEventListener('click',e=>{ if(!suppress||!e.detail) snap(!expanded()) },{signal})
  more.addEventListener('click',()=>{ release(); snap(!expanded()) },{signal})
  tab.addEventListener('keydown',e=>{
    if(!['ArrowUp','ArrowDown','Home','End'].includes(e.key)) return
    e.preventDefault()
    release()
    snap(e.key==='ArrowUp'||e.key==='End')
  },{signal})
  window.addEventListener('blur',cancel,{signal})
  window.addEventListener('resize',cancel,{signal})
  document.addEventListener('visibilitychange',()=>{ if(document.hidden) cancel() },{signal})
  modal.addEventListener('vq-surface-hide',release,{signal})
  modal.addEventListener('close',release,{signal})
  signal.addEventListener('abort',release,{once:true})
}
