import { glideCurve, seatCurve } from '../../tokens/timing.js'
import { motionAllowed } from '../../dom/preferences.js'
import { playback } from './motion.js'

const px=(v:number)=>v+'px'
type Box=Pick<DOMRect,'x'|'y'|'width'|'height'>
const x=(r:Box)=>r.x+r.width/2
const y=(r:Box)=>r.y+r.height/2

// Change the live page synchronously. Match the visible text block by its
// leading edge and height. An aperture moves with it without scaling text.
export function exchange(signal:AbortSignal,fixed=false) {
  const run=playback(signal)
  return (before:HTMLElement,after:HTMLElement,direction:number)=>{
    if(before===after)return
    const a=before.getBoundingClientRect()
    const style=getComputedStyle(before)
    const mask=style.clipPath, alpha=style.opacity
    const rtl=style.direction==='rtl'
    run.stop()
    before.hidden=true
    after.hidden=false
    if(!motionAllowed()||signal.aborted)return
    const b=after.getBoundingClientRect()
    if(!b.width||!b.height)return
    const sign=Math.sign(direction)*(rtl?-1:1)
    const dy=y(a)-y(b),dx=x(a)-x(b)
    const u=Math.min(18,b.width*.14)
    const inset=sign<0?'0% 0% 0% 34%':'0% 34% 0% 0%'
    const from=mask==='none'?{
      translate:px(dx+sign*u)+' '+px(dy),clipPath:'inset('+inset+' round 14px)',opacity:.16
    }:{translate:px(dx)+' '+px(dy),clipPath:mask,opacity:alpha}
    if(fixed)from.translate='0 0'
    run.start(after,[from,{translate:'0 0',opacity:1,clipPath:'inset(-3% -3% -3% -3% round 0px)'}],
      {duration:235+Math.min(65,Math.hypot(dx,dy)),easing:glideCurve})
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
    if(!end.width||!end.height)return
    // Keep the plate outside each step's moving aperture. Only the words
    // crossfade and the live buttons keep their settled hit rectangles.
    const box=wrap.getBoundingClientRect()
    Object.assign(plate.style,{left:px(end.x-box.x),top:px(end.y-box.y),width:px(end.width),height:px(end.height)})
    selected=after
    after.setAttribute('data-in-flight','')
    wrap.append(plate)
    const dx=x(start)-x(end),dy=y(start)-y(end),d=Math.hypot(dx,dy)
    const sx=start.width/end.width,sy=start.height/end.height
    const long=Math.min(.24,d/680)
    const frame=(u:number,stretch=0)=>{
      const k=stretch*long,vertical=Math.abs(dy)>Math.abs(dx)
      const w=1+(sx-1)*(1-u)+k*(vertical?-.38:1)
      const h=1+(sy-1)*(1-u)+k*(vertical?1:-.38)
      const r=13+stretch*11
      return {offset:u,transform:'translate('+px(dx*(1-u))+','+px(dy*(1-u))+') scale('+w+','+h+')',
        borderRadius:px(r/w)+' / '+px(r/h)}
    }
    run.start(plate,[frame(0),frame(.4,1),frame(.79,.48),frame(1)],
      {duration:Math.min(348,177+10.7*Math.sqrt(d)),easing:seatCurve},clear)
  }
  return {move,stop}
}

// Each tool branches from the actual centre of the trigger. A row that
// wraps on a narrow display uses the measured vertical offset as well.
// The icon remains close to its final size even at the point of separation.
export function branch(button:HTMLButtonElement,origin:DOMRect,hidden:boolean,on:boolean) {
  const rect=button.getBoundingClientRect()
  const style=getComputedStyle(button)
  const m=new DOMMatrixReadOnly(style.transform==='none'?undefined:style.transform)
  const dx=x(origin)-x(rect)+m.e,dy=y(origin)-y(rect)+m.f
  const fromX=hidden?dx:m.e,fromY=hidden?dy:m.f
  const fromW=hidden ? .91 : m.a,fromH=hidden ? .91 : m.d
  const tx=on?0:dx,ty=on?0:dy
  const distance=Math.hypot(tx-fromX,ty-fromY),horizontal=Math.abs(dx)>=Math.abs(dy)
  const clip=Math.min(1,distance/85),end=on?1:.91
  const start=hidden?0:Number(style.opacity)
  function pose(u:number,amount=0) {
    const lift=amount*clip
    const w=fromW+(end-fromW)*u+lift*(horizontal ? .14 : -.07)
    const h=fromH+(end-fromH)*u+lift*(horizontal?-.07:.14)
    const a=fromX+(tx-fromX)*u,b=fromY+(ty-fromY)*u-lift*4
    const alpha=on?Math.min(u*2.6,1):u*u
    return {offset:u,opacity:start+((on?1:0)-start)*alpha,
      transform:'translate('+px(a)+','+px(b)+') scale('+w+','+h+')',
      borderRadius:px(22/w)+' / '+px(22/h)}
  }
  const duration=(on?138:109)+Math.min(on?162:132,Math.sqrt(distance)*(on?10.8:8.3))
  return {frames:[pose(0),pose(.35,1),pose(.71,.57),pose(1)],
    closed:pose(1).transform,timing:{duration,easing:on?glideCurve:seatCurve}}
}

// A short form of the page reveal for a changing count or action result.
// Enter from the side of the activating control, without a second text node.
export function caption(output:HTMLElement,signal:AbortSignal) {
  const run=playback(signal)
  return (value:string,anchor:HTMLElement)=>{
    if(output.textContent===value)return
    const style=getComputedStyle(output)
    const active=run.active()
    const previous={clipPath:style.clipPath,opacity:style.opacity,translate:style.translate}
    run.stop()
    output.textContent=value
    if(!value||signal.aborted||!motionAllowed())return
    const box=output.getBoundingClientRect(),origin=anchor.getBoundingClientRect()
    if(!box.width||!box.height)return
    const dx=x(origin)-x(box),dy=y(origin)-y(box)
    const step=(d:number)=>px(Math.max(-8,Math.min(8,d*.22)))
    const edge=Math.abs(dx)>Math.abs(dy)?(dx<0?'0% 46% 0% 0%':'0% 0% 0% 46%'):
      (dy<0?'0% 0% 46% 0%':'46% 0% 0% 0%')
    const from=active?previous:{opacity:.28,translate:step(dx)+' '+step(dy),clipPath:'inset('+edge+' round 12px)'}
    run.start(output,[from,{opacity:1,translate:'0 0',clipPath:'inset(-4% -4% -4% -4% round 0px)'}],
      {duration:201,easing:glideCurve})
  }
}
