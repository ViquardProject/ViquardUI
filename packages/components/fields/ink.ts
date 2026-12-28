import { feedback } from './motion.js'
import { motionAllowed } from '../../dom/preferences.js'
import { seatCurve, revealCurve, glideCurve } from '../../tokens/timing.js'

// A focus contour is the only element that moves over OTP cells.
// Never read digits, paint text into the contour or move the actual input.
export function cursor(row:HTMLElement,signal:AbortSignal) {
  const ring=document.createElement('i')
  ring.setAttribute('aria-hidden','true')
  ring.className='vf-cursor'
  const play=feedback(signal)
  let previous:HTMLElement|undefined, current:Animation|undefined
  const clear=()=>{
    ring.remove()
    delete row.dataset.vfTravel
  }
  signal.addEventListener('abort',clear,{once:true})
  return (next:HTMLElement|undefined)=>{
    const prior=previous
    previous=next
    if(!next||!prior||next===prior||signal.aborted||!motionAllowed())return
    const from=(ring.isConnected?ring:prior).getBoundingClientRect()
    const opacity=ring.isConnected ? Number(getComputedStyle(ring).opacity) : 1
    const to=next.getBoundingClientRect()
    const origin=row.getBoundingClientRect()
    if(!to.width||!from.width)return
    const dx=from.x-to.x+(from.width-to.width)/2
    const dy=from.y-to.y+(from.height-to.height)/2
    const stretch=Math.min(.28,Math.abs(dx)/450)
    Object.assign(ring.style,{left:to.x-origin.x+'px',top:to.y-origin.y+'px',width:to.width+'px',height:to.height+'px'})
    if(!ring.isConnected)row.append(ring)
    row.dataset.vfTravel=''
    const run=current=play(ring,[
      {opacity,translate:dx+'px '+dy+'px',scale:from.width/to.width+' '+from.height/to.height},
      {offset:.43,opacity:1,translate:dx*.57+'px '+dy*.57+'px',scale:(1+stretch)+' '+(1-.36*stretch)},
      {opacity:1,translate:'0 0',scale:'1'}
    ],Math.min(266,147+Math.sqrt(Math.abs(dx))*8),seatCurve)
    if(run)void run.finished.then(()=>{if(run===current)clear()},()=>{})
    else clear()
  }
}

// Keep the textual value in the actual live region, exposing it immediately
// while a rounded aperture opens over the changed text.
export function morphLabel(output:HTMLOutputElement,signal:AbortSignal){
  const play=feedback(signal)
  let mounted=false
  return (value:string)=>{
    if(output.textContent===value)return
    const prior=output.textContent
    const old=output.getBoundingClientRect()
    const current=getComputedStyle(output)
    const opacity=current.clipPath!=='none'?Number(current.opacity):.62
    const mask=current.clipPath!=='none'?current.clipPath:'inset(10% 24% round 12px)'
    output.value=value
    play.stop(output)
    if(!mounted||!value){mounted=true;return}
    const end=output.getBoundingClientRect()
    const dx=prior?old.left-end.left+(old.width-end.width)*.5:0
    play(output,[{opacity,translate:dx+'px 0',clipPath:mask},
      {opacity:1,translate:'0 0',clipPath:'inset(0% 0% round 0px)'}],205,revealCurve)
  }
}

// Reconcile discrete rows by label, including common appointment times.
// New choices emerge from their nearest reading edge in a short sequence.
export function rowChange(signal:AbortSignal) {
  const play=feedback(signal)
  return (el:HTMLElement,update:()=>void,direction:number,depth=0)=>{
    if(!direction||!motionAllowed()||signal.aborted)return update()
    const nodes=()=>Array.from(el.querySelectorAll('button'))
    const prior=nodes()
    const old=new Map(prior.map(node=>[node.textContent,{
      box:node.firstElementChild!.getBoundingClientRect(), opacity:getComputedStyle(node).opacity
    }]))
    for(const node of prior){play.stop(node);play.stop(node.firstElementChild!)}
    update()
    const dir=(getComputedStyle(el).direction==='rtl'?-1:1)*Math.sign(direction)
    const bounds=el.getBoundingClientRect()
    const rows=nodes().map(node=>({node,box:node.firstElementChild!.getBoundingClientRect(),opacity:getComputedStyle(node).opacity}))
    for(const [i,{node,box,opacity}] of rows.entries()){
      if(!box.width||box.bottom<bounds.top||box.top>bounds.bottom||i>14)continue
      const ink=node.firstElementChild!
      const from=old.get(node.textContent)
      if(from){
        const dx=from.box.x-box.x,dy=from.box.y-box.y
        if(Math.hypot(dx,dy)>.25)play(ink,[{translate:dx+'px '+dy+'px'},{translate:'0 0'}],232,glideCurve)
        if(from.opacity!==opacity)play(node,[{opacity:from.opacity},{opacity}],182,revealCurve)
      }else {
        const left=dir>0?0:70
        const start={opacity:.14,translate:dir*10+'px 0',clipPath:'inset(8% '+(70-left)+'% 8% '+left+'% round 17px)'}
        play(ink,[start,{...start,offset:Math.min(.27,.12*depth+i*.034)},
          {opacity:1,translate:'0 0',clipPath:'inset(0% 0% 0% 0% round 14px)'}],260+32*depth,seatCurve)
      }
    }
  }
}
