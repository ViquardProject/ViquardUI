import { motionPlan, tabMotion } from '../../dom/transitions.js'
import { glideCurve, revealCurve, seatCurve } from '../../tokens/timing.js'
import { motionAllowed } from '../../dom/preferences.js'
import { playback } from './motion.js'

const px=(v:number)=>v+'px'
type Box=Pick<DOMRect,'x'|'y'|'width'|'height'>
const x=(r:Box)=>r.x+r.width/2
const y=(r:Box)=>r.y+r.height/2

// Keep the live page in place. A shared parent carries the fade during rapid changes.
export function exchange(signal:AbortSignal) {
  const change=tabMotion(signal)
  return (before:HTMLElement,after:HTMLElement)=>{
    if(before===after)return
    before.hidden=true
    after.hidden=false
    const parent=after.parentElement
    change(parent?.matches('output,[data-pages]')?parent:after)
  }
}

// The selection plate is separate from the label so it can stretch across
// unequal slots and round into a capsule while the words stay at 1x.
export function choiceTravel(wrap:HTMLElement,signal:AbortSignal) {
  const run=playback(signal)
  let selected:HTMLElement|undefined
  const plate=document.createElement('i')
  plate.className='vq-crystal vq-sf-selection'
  plate.setAttribute('aria-hidden','true')
  function clear() {
    selected?.removeAttribute('data-in-flight')
    selected=undefined
    plate.remove()
  }
  function stop(){run.stop();clear()}
  signal.addEventListener('abort',clear,{once:true})
  function move(before:HTMLElement|undefined,after:HTMLElement|undefined,change:()=>void) {
    if(before===after)return change()
    const start=plate.isConnected?plate.getBoundingClientRect():before?.getBoundingClientRect()
    stop()
    change()
    if(!after||!start?.width||signal.aborted||!motionAllowed())return
    const end=after.getBoundingClientRect()
    const box=wrap.getBoundingClientRect()
    const plan=motionPlan('selection',start,end,box)
    if(plan.mode==='still')return
    Object.assign(plate.style,{left:px(end.x-box.x),top:px(end.y-box.y),width:px(end.width),height:px(end.height)})
    selected=after
    after.setAttribute('data-in-flight','')
    wrap.append(plate)
    if(plan.mode==='fade')return run.start(plate,[{opacity:.68},{opacity:1}],{duration:plan.duration,easing:revealCurve},clear)
    const dx=x(start)-x(end),dy=y(start)-y(end),d=Math.hypot(dx,dy)
    const sx=start.width/end.width,sy=start.height/end.height
    const long=Math.min(.065,d/1400)
    const frame=(u:number,stretch=0)=>{
      const k=stretch*long,vertical=Math.abs(dy)>Math.abs(dx)
      const w=1+(sx-1)*(1-u)+k*(vertical?-.38:1)
      const h=1+(sy-1)*(1-u)+k*(vertical?1:-.38)
      const r=13+stretch*4
      return {offset:u,transform:'translate('+px(dx*(1-u))+','+px(dy*(1-u))+') scale('+w+','+h+')',
        borderRadius:px(r/w)+' / '+px(r/h)}
    }
    run.start(plate,[frame(0),frame(.4,1),frame(.79,.48),frame(1)],
      {duration:plan.duration,easing:seatCurve},clear)
  }
  return {move,stop}
}

// Separate from the trigger at the final icon size. Sample the current
// translation and opacity before replacing an interrupted animation.
export function branch(button:HTMLButtonElement,origin:DOMRect,hidden:boolean,on:boolean) {
  const rect=button.getBoundingClientRect()
  const style=getComputedStyle(button)
  const m=new DOMMatrixReadOnly(style.transform==='none'?undefined:style.transform)
  const dx=x(origin)-x(rect)+m.e,dy=y(origin)-y(rect)+m.f
  const fromX=hidden?dx:m.e,fromY=hidden?dy:m.f
  const tx=on?0:dx,ty=on?0:dy
  const distance=Math.hypot(tx-fromX,ty-fromY)
  const translate=(a:number,b:number)=>'translate('+px(a)+','+px(b)+')'
  const frames=[
    {transform:translate(fromX,fromY),opacity:hidden?0:Number(style.opacity)},
    {transform:translate(tx,ty),opacity:on?1:0}
  ]
  const duration=(on?105:85)+Math.min(95,Math.sqrt(distance)*7)
  return {frames,closed:translate(dx,dy),timing:{duration,easing:on?glideCurve:seatCurve}}
}

export function caption(output:HTMLElement,signal:AbortSignal) {
  const change=tabMotion(signal)
  return (value:string)=>{
    if(output.textContent===value)return
    output.textContent=value
    if(value)change(output)
  }
}
