import { motionPlan } from '../../dom/transitions.js'
import { afterControlReset } from '../shared/field-reset.js'
import { motionAllowed, watchMotion } from '../../dom/preferences.js'
import { seatCurve, revealCurve } from '../../tokens/timing.js'

function play(el:HTMLElement, keys:Keyframe[], duration:number, easing:string, signal:AbortSignal, end?:()=>void) {
  const a=el.animate(keys,{duration,easing})
  a.id='vq-value'
  const stop=()=>a.cancel()
  signal.addEventListener('abort',stop,{once:true})
  const clear=()=>{ signal.removeEventListener('abort',stop); end?.() }
  void a.finished.then(clear,clear)
  watchMotion(a)
  return a
}

export function roll(input:HTMLInputElement,direction:number,signal:AbortSignal) {
  if(!input.animate || !motionAllowed() || signal.aborted) return
  const active=input.getAnimations().find(a=>a.id==='vq-value')
  const {translate,opacity,scale}=getComputedStyle(input)
  active?.cancel()
  const pose:Keyframe=active ? {translate,opacity,scale} : {translate:'0 '+direction*.31+'em',opacity:.47,scale:'1 .89'}
  const keys:Keyframe[]=[pose]
  // A stream of clicks keeps the number legible. Briefly lead the turn
  // without resetting the numeral to its full entrance displacement.
  if(active)keys.push({translate:'0 '+direction*.084+'em',opacity:.92,scale:'1 .97',offset:.34})
  keys.push({translate:'0 0',opacity:1,scale:'1 1'})
  play(input,keys,active?133:171,active?seatCurve:revealCurve,signal)
}

// Only the material footprint lingers. The removed button leaves the focus
// order and the accessibility tree immediately, with no copied caption.
export function shrinkChip(chip:HTMLElement,signal:AbortSignal) {
  if(!chip.animate || !motionAllowed() || signal.aborted)return
  const rect=chip.getBoundingClientRect()
  if(!rect.width || !rect.height)return
  const rim=document.createElement('i')
  rim.className='vq-chip-retreat'
  rim.setAttribute('aria-hidden','true')
  Object.assign(rim.style,{position:'absolute',pointerEvents:'none',width:rect.width+'px',height:rect.height+'px',left:'0',top:'0'})
  chip.after(rim)
  const base=rim.getBoundingClientRect()
  rim.style.left=rect.left-base.left+'px'
  rim.style.top=rect.top-base.top+'px'
  play(rim,[{scale:'1',opacity:.89},{scale:'.61 .86',opacity:.45,offset:.47},
    {scale:'.25 .36',opacity:0}],158,seatCurve,signal,()=>rim.remove())
}

// Only the ink travels. Keep both native radios, their labels and their
// keyboard hit targets in their final positions throughout the change.
export function pickRadio(root:HTMLElement,signal:AbortSignal) {
  for (const group of root.querySelectorAll<HTMLElement>('[role=radiogroup]')) {
    const checked=()=>group.querySelector<HTMLInputElement>('input[type=radio]:checked')
    let selected=checked()
    let bead:HTMLElement|undefined,flight:Animation|undefined
    function clear(){
      flight?.cancel()
      bead?.remove()
      bead=flight=undefined
    }
    signal.addEventListener('abort',clear,{once:true})
    afterControlReset(Array.from(group.querySelectorAll<HTMLInputElement>('input[type=radio]')),signal,()=>{
      clear()
      selected=checked()
    })
    group.addEventListener('change',event=>{
      const next=event.target
      if(!(next instanceof HTMLInputElement) || next.type!=='radio' || !next.checked) return
      const prior=selected
      selected=next
      if(!prior || prior===next || !motionAllowed() || !group.animate)return clear()
      const first=prior.getBoundingClientRect()
      const from=bead?.getBoundingClientRect()??first
      const start=bead && getComputedStyle(bead)
      const scale=start?.scale??'1',opacity=start?.opacity??'1'
      const to=next.getBoundingClientRect()
      clear()
      const plan=motionPlan('selection',first,to,group.getBoundingClientRect())
      if(plan.mode!=='move')return
      const dot=document.createElement('span')
      dot.className='vq-transfer'
      dot.setAttribute('aria-hidden','true')
      group.append(dot)
      bead=dot
      // Absolute insets start at the padding edge, inside any group divider.
      const box=dot.offsetParent??group
      const parent=box.getBoundingClientRect()
      dot.style.left=to.x+to.width/2-parent.x-box.clientLeft+box.scrollLeft-5+'px'
      dot.style.top=to.y+to.height/2-parent.y-box.clientTop+box.scrollTop-5+'px'
      const dx=from.x+from.width/2-to.x-to.width/2,dy=from.y+from.height/2-to.y-to.height/2
      const stretch=Math.min(.22,Math.hypot(dx,dy)/345)
      const middle=Math.abs(dx)>Math.abs(dy)?1+stretch+' .88':'.88 '+(1+stretch)
      // Bend below the intervening label. Reversing reuses the existing
      // height above the baseline rather than adding another full arc.
      const bend=Math.min(15,Math.abs(dx)*.29)
      const mid=dx*.51+'px '+Math.max(dy*.51,bend)+'px'
      flight=play(dot,[{translate:dx+'px '+dy+'px',scale,opacity},
        {translate:mid,scale:middle,opacity:1,offset:.49},{scale:'.97',opacity:1,offset:.86},
        {translate:'0 0',scale:'1',opacity:1}],
        plan.duration,seatCurve,signal,()=>{
          if(dot===bead)clear()
        })
    },{signal})
  }
}
