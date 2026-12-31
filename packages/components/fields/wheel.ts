import { interruption, motionAllowed } from '../../dom/preferences.js'
import { cancelFrame, requestFrame } from '../../dom/scheduler.js'
import { watchDisabled } from '../shared/disabled.js'
import { two } from './model.js'
import type { lightBand } from './motion.js'

type Band=ReturnType<typeof lightBand>
const clamp=(x:number,bound:number)=>Math.min(bound,Math.max(-bound,x))

/** Recycle only the off-screen row. Keep five rows on one fractional axis,
 * including during a direction change and across the 59 → 00 boundary. */
function cylinder(el:HTMLElement,total:number,inc:number) {
  const strip=el.querySelector<HTMLElement>('div')!
  const slots=strip.querySelectorAll('span')
  return (position:number)=>{
    const item=Math.round(position),offset=item-position
    slots.forEach((slot,i)=>{
      const distance=i-2+offset
      const angle=clamp(distance,2)*.53
      const text=two(((item+i-2)%total+total)%total*inc)
      if(slot.textContent!==text) slot.textContent=text
      const scale=.84+.16*Math.cos(angle*1.7)
      const dy=100*(Math.sin(angle)/.53-distance)
      slot.style.transform='translateY('+dy+'%) rotateX('+(-angle)+'rad) scale('+scale+')'
      slot.style.opacity=String(.3+.7*Math.cos(angle)**2)
    })
    strip.style.transform='translateY('+(offset*20)+'%)'
  }
}

// Solve the normalized tap curve's time coordinate by bisection. Recompute
// the first control point on release from the measured signed velocity, in
// rows per second. The final two ordinates coincide for a zero-speed stop.
function progress(t:number,first:number) {
  let lo=0,hi=1
  for(let i=0;i<14;i++){
    const u=(lo+hi)*.5,r=1-u
    if(u*(3*r*r*.374+3*r*u*.196+u*u)<t) lo=u
    else hi=u
  }
  return lo*(3*(1-lo)**2*first+lo*(3-2*lo))
}

function keyGoal(goal:number,total:number,n:number,end?:boolean) {
  if(end===undefined) return goal+n
  const delta=(end?total-1:0)-(goal%total+total)%total
  return goal+delta-(Math.abs(delta)>total/2?Math.sign(delta)*total:0)
}

function trajectory(distance:number,v:number|undefined) {
  const duration=Math.min(375,164+83*Math.sqrt(Math.abs(distance)))
  const first=v===undefined ? .205 : Math.max(-.51,Math.min(1.17,v*.000374*duration/distance))
  const began=performance.now()
  return {began,duration,first}
}

interface Wheel {
  start: (touch:boolean)=>void
  drag: (dy:number,v:number)=>void
  release: (dy:number,v:number)=>void
  cancel: ()=>void
  nudge: (n:number,end?:boolean)=>void
}

function movement(el:HTMLElement,signal:AbortSignal,index:number,band:Band,
  total:number,inc:number,initial:number,save:(n:number)=>void):Wheel {
  const draw=cylinder(el,total,inc)
  let position=initial,goal=initial,base=initial,speed=0,frame=0,kinetic=false
  function stop(){
    cancelFrame(frame)
    frame=0
    guard.disconnect()
  }
  function rest() {
    stop()
    position=goal=(goal%total+total)%total
    speed=0
    draw(position)
    band.end(el)
  }
  const guard=interruption(rest)
  function settle(next:number,v:number|undefined) {
    stop()
    const start=position,distance=next-start
    if(next!==goal) save(((next%total+total)%total)*inc)
    goal=next
    if(signal.aborted || !motionAllowed() || Math.abs(distance)<.001) return rest()
    const {began,duration,first}=trajectory(distance,v)
    let stamp=began
    band.start(el,index)
    guard.start()
    const step=(now:number)=>{
      const t=(now-began)/duration
      if(t>=1 || !el.isConnected) return rest()
      if(now>stamp) {
        const x=start+distance*progress(t,first)
        speed=(x-position)*1000/(now-stamp)
        position=x
        stamp=now
        draw(position)
        band.speed(el,speed)
      }
      frame=requestFrame(step)
    }
    frame=requestFrame(step)
  }
  signal.addEventListener('abort',rest,{once:true})
  draw(position)
  return {
    start(touch){ stop();base=position;kinetic ||= touch;band.start(el,index) },
    drag(dy,v){ position=base+dy;draw(position);band.speed(el,v) },
    release(dy,v){
      const next=Math.round((kinetic?base:goal)+dy)
      kinetic=true
      settle(next,v)
    },
    cancel(){ settle(goal,0) },
    nudge(n,end){
      kinetic=false
      settle(keyGoal(goal,total,n,end),frame?speed:undefined)
    }
  }
}

function keys(el:HTMLElement,signal:AbortSignal,wheel:Wheel,disabled:()=>boolean) {
  const steps:Record<string,number>={ArrowUp:-1,ArrowDown:1,ArrowLeft:-1,ArrowRight:1,PageUp:-5,PageDown:5}
  el.addEventListener('keydown',e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||el.hasAttribute('data-moving')||disabled()) return
    if(Object.hasOwn(steps,e.key)) wheel.nudge(steps[e.key]!)
    else if(e.key==='Home'||e.key==='End') wheel.nudge(0,e.key==='End')
    else return
    e.preventDefault()
  },{signal})
  let delta=0,stamp=0
  el.addEventListener('wheel',e=>{
    if(!el.matches(':focus')||e.ctrlKey||!e.deltaY||e.shiftKey||el.hasAttribute('data-moving')||disabled()) return
    e.preventDefault()
    if(e.timeStamp-stamp>200 || delta*e.deltaY<0) delta=0
    stamp=e.timeStamp
    delta+=e.deltaMode ? Math.sign(e.deltaY)*32 : e.deltaY
    if(Math.abs(delta)>=28){wheel.nudge(Math.sign(delta));delta=0}
  },{passive:false,signal})
}

function pointer(el:HTMLElement,signal:AbortSignal,wheel:Wheel,disabled:()=>boolean) {
  let id=-1,y=0,height=1,tap=0,when=0,last=0,v=0,moved=false
  const release=()=>{
    const pointer=id
    id=-1
    if(el.hasPointerCapture(pointer)) el.releasePointerCapture(pointer)
    delete el.dataset.moving
  }
  const cancel=()=>{
    if(id===-1) return
    release()
    wheel.cancel()
  }
  el.addEventListener('pointerdown',e=>{
    if(id!==-1 || !e.isPrimary || e.button!==0 || disabled()) return
    el.focus({preventScroll:true})
    if(signal.aborted||disabled())return
    const rect=el.getBoundingClientRect()
    height=rect.height/3
    y=last=e.clientY
    when=e.timeStamp
    moved=false
    v=0
    id=e.pointerId
    tap=clamp(Math.round((y-rect.top)/height-1.5),1)
    el.setPointerCapture(id)
    el.dataset.moving=''
    wheel.start(e.pointerType==='touch')
  },{signal})
  el.addEventListener('pointermove',e=>{
    if(e.pointerId!==id) return
    if(disabled())return cancel()
    const dt=Math.max(1,e.timeStamp-when)
    const speed=(last-e.clientY)*1000/(height*dt)
    if(v*speed<0) v=0
    v+=(speed-v)*-Math.expm1(-dt/42)
    when=e.timeStamp
    last=e.clientY
    moved ||= Math.abs(y-last)>4
    wheel.drag((y-last)/height,v)
  },{signal})
  el.addEventListener('pointerup',e=>{
    if(e.pointerId!==id) return
    if(disabled())return cancel()
    const dy=(y-e.clientY)/height
    release()
    if(!moved && Math.abs(y-e.clientY)<=4) return e.pointerType==='touch'?wheel.release(tap,0):wheel.nudge(tap)
    v*=Math.exp(-(e.timeStamp-when)/44)
    // A precise one-row swipe stays one step even when performed quickly.
    const ramp=motionAllowed()?Math.max(0,Math.min(1,(Math.abs(dy)-1.14)/.8)):0
    const coast=ramp*2.4*Math.tanh(Math.sign(v)*Math.max(0,Math.abs(v)-3.5)*.045)
    wheel.release(dy+coast,v)
  },{signal})
  for(const type of ['pointercancel','lostpointercapture'] as const) {
    el.addEventListener(type,e=>{if(e.pointerId===id) cancel()},{signal})
  }
  el.addEventListener('keydown',e=>{if(e.key==='Escape'&&id!==-1){e.preventDefault();cancel()}},{signal})
  return cancel
}

export function wheel(el:HTMLElement,signal:AbortSignal,index:number,band:Band,
  total:number,inc:number,initial:number,field:HTMLInputElement,save:(n:number)=>void) {
  const flow=movement(el,signal,index,band,total,inc,initial/inc,save)
  const disabled=()=>field.matches(':disabled')
  keys(el,signal,flow,disabled)
  const cancel=pointer(el,signal,flow,disabled)
  const sync=()=>{
    const off=disabled()
    el.tabIndex=off?-1:0
    el.setAttribute('aria-disabled',String(off))
    if(off){
      cancel()
      if(document.activeElement===el)el.blur()
    }
  }
  watchDisabled(field,signal,sync)
  sync()
  el.addEventListener('blur',cancel,{signal})
  window.addEventListener('blur',cancel,{signal})
  document.addEventListener('visibilitychange',()=>{if(document.hidden) cancel()},{signal})
  signal.addEventListener('abort',cancel,{once:true})
}
