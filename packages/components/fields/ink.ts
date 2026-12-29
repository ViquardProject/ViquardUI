import { motionPlan } from '../../dom/transitions.js'
import { feedback } from './motion.js'
import { motionAllowed } from '../../dom/preferences.js'
import { adaptive, seatCurve, revealCurve } from '../../tokens/timing.js'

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

// Keep the live region stationary and sample its current opacity on interruption.
export function morphLabel(output:HTMLOutputElement,signal:AbortSignal){
  const play=feedback(signal)
  let mounted=false
  return (value:string)=>{
    if(output.textContent===value)return
    const animate=mounted && value && !signal.aborted && motionAllowed()
    const opacity=animate?Number(getComputedStyle(output).opacity):1
    output.value=value
    mounted=true
    if(!animate)return play.stop(output)
    play(output,[{opacity:opacity<1?opacity:.78},{opacity:1}],adaptive.fade,revealCurve)
  }
}

// Keep choices in their final slots. Only fade changed labels in a short list.
export function rowChange(signal:AbortSignal) {
  const play=feedback(signal)
  return (el:HTMLElement,update:()=>void,animate:boolean)=>{
    if(!animate||!motionAllowed()||signal.aborted)return update()
    const prior=el.querySelectorAll('button')
    const old=prior.length<=15?Array.from(prior,node=>({
      label:node.textContent,opacity:Number(getComputedStyle(node).opacity)
    })):[]
    for(const node of prior)play.stop(node)
    update()
    const next=el.querySelectorAll('button')
    if(next.length>15)return
    const bounds=el.getBoundingClientRect()
    const rows=Array.from(next,node=>({node,box:node.getBoundingClientRect(),opacity:Number(getComputedStyle(node).opacity)}))
    for(const [i,{node,box,opacity}] of rows.entries()){
      const previous=old[i]
      const from=previous && (previous.label===node.textContent||previous.opacity<1)?previous.opacity:opacity*.76
      if(Math.abs(from-opacity)<.01)continue
      const plan=motionPlan('selection',null,box,bounds)
      if(plan.mode==='fade')play(node,[{opacity:from},{opacity}],plan.duration,revealCurve)
    }
  }
}
