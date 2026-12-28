import { backdropLens } from '../../packages/components/basic.js'
import { glassAllowed, interruption } from '../../packages/dom/preferences.js'
import { localPixels } from '../../packages/tokens/budget.js'
import { seatCurve } from '../../packages/tokens/timing.js'

type Box = { x:number, y:number, w:number, h:number }

// Coordinates live in the scrolling content, including in RTL. Reading the
// visible lens before replacing a preview tab keeps reversals continuous.
function bounds(port:HTMLElement,element:HTMLElement):Box {
  const container=port.getBoundingClientRect(),box=element.getBoundingClientRect()
  return {
    x:box.left-container.left+port.scrollLeft-port.clientLeft,
    y:box.top-container.top+port.scrollTop-port.clientTop,
    w:box.width,h:box.height
  }
}

// The lens must never add overflow after a close or Alt+Delete removes tabs.
function fitStart(port:HTMLElement,from:Box) {
  const rightToLeft=getComputedStyle(port).direction==='rtl'
  const min=rightToLeft ? port.clientWidth-port.scrollWidth : 0
  const w=Math.min(from.w,port.scrollWidth)
  return {
    x:Math.max(min,Math.min(from.x,min+port.scrollWidth-w)),
    y:Math.max(0,Math.min(from.y,port.scrollHeight-from.h)),w,h:from.h
  }
}

function flight(node:HTMLElement,from:Box,to:Box) {
  const dx=from.x-to.x,dy=from.y-to.y
  const distance=Math.hypot(dx,dy,from.w-to.w,from.h-to.h)
  const duration=Math.min(328,184+9*Math.sqrt(distance))
  const start='translate('+dx+'px,'+dy+'px) scale('+from.w/to.w+','+from.h/to.h+')'
  const reverse=Math.abs(dx)>Math.abs(dy)?dx>0:dy>0
  const head=reverse?'6% 0%':'94% 0%',tail=reverse?'94% 0%':'6% 0%'
  return node.animate([
    {transform:start,opacity:.76,backgroundPosition:head},
    {opacity:.96,offset:.39},
    {transform:'none',opacity:.84,backgroundPosition:tail}
  ],{duration,easing:seatCurve})
}

/** Only the compositor samples the tab list. No text, JSON, user data or
 * screenshots are copied. Native buttons keep focus and all hit targets. */
export function fileLens(port:HTMLElement,signal:AbortSignal) {
  const node=document.createElement('span')
  node.className='studio-file-lens'
  node.setAttribute('aria-hidden','true')
  let selected:HTMLElement|undefined,run:Animation|undefined,release:(()=>void)|undefined
  function clear() {
    run?.cancel()
    release?.()
    run=release=undefined
    guard.disconnect()
    node.remove()
    delete port.dataset.fileTravel
  }
  const guard=interruption(clear,glassAllowed)
  signal.addEventListener('abort',clear,{once:true})
  function move(start:Box,target:HTMLElement) {
    if(signal.aborted || !glassAllowed()) return
    const to=bounds(port,target)
    if(!to.w || !to.h) return
    const from=fitStart(port,start)
    if(Math.hypot(from.x-to.x,from.w-to.w,from.y-to.y,from.h-to.h)<.5) return
    port.dataset.fileTravel=''
    node.style.left=to.x+'px'
    node.style.top=to.y+'px'
    node.style.width=to.w+'px'
    node.style.height=to.h+'px'
    port.append(node)
    const budget=document.documentElement.dataset
    if(budget.tier==='L2' && !budget.opticsBudget && to.w*to.h*devicePixelRatio**2<=localPixels.highlight) {
      release=backdropLens(node,node.getBoundingClientRect())
    }
    guard.start()
    const animation=run=flight(node,from,to)
    const done=()=>{if(run===animation) clear()}
    void animation.finished.then(done,done)
  }
  function begin(next:HTMLElement,animated=true,reshaped=false) {
    const prior=selected
    selected=next
    if(!animated || !prior || signal.aborted || !glassAllowed() || !node.animate) {clear();return}
    if(prior===next && !reshaped) return
    const from=bounds(port,node.parentNode?node:prior)
    clear()
    if(from.w && from.h) return ()=>move(from,next)
    return
  }
  return {begin,clear}
}
