import { glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { dragStrain } from '../../dom/strain.js'
import { backdropLens } from '../shared/facet.js'

const clamp=(x:number)=>Math.max(-1,Math.min(1,x))

function aim(lens:HTMLElement,box:DOMRect,contact:number,offset:number,y:number) {
  const x=clamp(contact*.48+Math.tanh(offset/36)*.72)
  const v=clamp((y-box.top)*2/box.height-1)
  lens.style.setProperty('--vq-flare-x',50+39*x+'%')
  lens.style.setProperty('--vq-flare-y',50+37*v+'%')
  lens.style.setProperty('--vq-flare-turn',Math.atan2(x,1-.66*v)+'rad')
}

function rise(lens:HTMLElement,motion?:Animation) {
  if(!lens.animate)return
  const css=getComputedStyle(lens)
  const scale=motion?css.scale:'.46 .72'
  const lift=motion?Number(css.opacity):0
  const left=motion?css.left:'50%'
  motion?.cancel()
  // Two fitted lobes of pressOff in switch-motion.json. The width
  // and height gains follow the resting divider and its rounded caps.
  const peak=(1-lift)*3.3/20.1
  return lens.animate([
    {scale,left,opacity:lift,easing:'cubic-bezier(.41,0,.279,1)'},
    {scale:`${1+.54*peak} ${1+.28*peak}`,opacity:1,offset:153/295,easing:'cubic-bezier(.203,0,.763,1)'},
    {scale:'1 1',opacity:1}
  ],{duration:295-118*lift})
}

function retract(lens:HTMLElement,motion:Animation,offset:number) {
  const css=getComputedStyle(lens)
  const from={scale:css.scale,opacity:css.opacity,left:parseFloat(css.left)+offset+'px'}
  motion.cancel()
  const end={scale:'.46 .72',opacity:0,left:'50%'}
  const short=Number(from.opacity)<.36
  const frames=short
    ? [from,{scale:'.84 .91',opacity:.72,offset:.34},end]
    : [from,end]
  return lens.animate(frames,{
    duration:short?210:140+84*Number(from.opacity),easing:'cubic-bezier(.32,0,.495,1)',fill:'forwards'
  })
}

// The hit target stays fixed while the capsule follows the fractional
// preview offset. A new grab takes over the current lift and velocity.
export function dividerLens(handle:HTMLElement, signal:AbortSignal) {
  const lens=document.createElement('i')
  lens.setAttribute('aria-hidden','true')
  lens.className='vq-divider-lens'
  const strain=dragStrain(lens,signal)
  let unmap:(()=>void)|undefined, motion:Animation|undefined
  let box:DOMRect, travel=0, last=0, contact=0
  function remove(){
    motion?.cancel()
    motion=undefined
    unmap?.()
    unmap=undefined
    strain.clear()
    lens.remove()
    handle.removeAttribute('data-lens')
  }
  function press(e:PointerEvent) {
    if(!glassAllowed()||!handle.closest('.vq-liquid')||signal.aborted)return
    box=handle.getBoundingClientRect()
    if(!box.width||box.height<20)return
    const table=!!handle.closest('.vq-table')
    const width=table?22:28, height=Math.round(Math.min(box.height-4,table?36:74))
    contact=clamp((e.clientX-box.left)*2/box.width-1)
    last=0
    if(!lens.isConnected){
      travel=0
      strain.start(0,0)
      lens.style.width=width+'px'
      lens.style.height=height+'px'
      handle.append(lens)
      if(document.documentElement.dataset.tier==='L2'){
        unmap=backdropLens(lens,new DOMRect(0,0,width,height))
      }
    }
    aim(lens,box,contact,0,e.clientY)
    handle.setAttribute('data-lens','')
    motion=rise(lens,motion)
  }
  function move(offset:number,e:PointerEvent){
    if(!lens.isConnected)return
    travel+=offset-last
    last=offset
    strain.move(travel,0)
    aim(lens,box,contact,offset,e.clientY)
  }
  function release(offset=0){
    if(!lens.isConnected||!motion||!glassAllowed())return remove()
    motion=retract(lens,motion,offset)
    const active=motion
    void active.finished.then(()=>{if(motion===active)remove()},()=>undefined)
  }
  watchPreferences(()=>{if(!glassAllowed()||document.documentElement.dataset.tier!=='L2'&&unmap)remove()},signal)
  signal.addEventListener('abort',remove,{once:true})
  return {press,move,release,remove}
}
