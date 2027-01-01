import { motionAllowed, watchMotion } from '../../dom/preferences.js'
import { seatCurve } from '../../tokens/timing.js'

export function play(el:HTMLElement, keys:Keyframe[], duration:number, easing:string, signal:AbortSignal, end?:()=>void) {
  const a=el.animate(keys,{duration,easing})
  a.id='vq-value'
  const stop=()=>a.cancel()
  signal.addEventListener('abort',stop,{once:true})
  const clear=()=>{ signal.removeEventListener('abort',stop); end?.() }
  void a.finished.then(clear,clear)
  watchMotion(a)
  return a
}

// Only the material footprint lingers. The removed button leaves the focus
// order and the accessibility tree immediately, with no copied caption.
export function shrinkChip(chip:HTMLElement,signal:AbortSignal,group?:HTMLElement) {
  if(!chip.animate || !motionAllowed() || signal.aborted)return
  const rect=chip.getBoundingClientRect()
  if(!rect.width || !rect.height)return
  const rim=document.createElement('i')
  rim.className='vq-chip-retreat'
  rim.setAttribute('aria-hidden','true')
  Object.assign(rim.style,{position:'absolute',pointerEvents:'none',width:rect.width+'px',height:rect.height+'px',left:'0',top:'0'})
  if (group && chip.offsetParent===group) {
    const base=group.getBoundingClientRect()
    rim.style.left=rect.left-base.left-group.clientLeft+group.scrollLeft+'px'
    rim.style.top=rect.top-base.top-group.clientTop+group.scrollTop+'px'
    chip.after(rim)
  } else {
    chip.after(rim)
    const base=rim.getBoundingClientRect()
    rim.style.left=rect.left-base.left+'px'
    rim.style.top=rect.top-base.top+'px'
  }
  return play(rim,[{scale:'1',opacity:.89},{scale:'.61 .86',opacity:.45,offset:.47},
    {scale:'.25 .36',opacity:0}],158,seatCurve,signal,()=>rim.remove())
}
