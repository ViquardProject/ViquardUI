import { motionAllowed, watchMotion } from '../../dom/preferences.js'
import { seatCurve } from '../../tokens/timing.js'

type Pose={y:number,height:number,shown:number}

// A filter preserves order. A returning row starts at the edge of its
// visible neighbour and reveals exactly as much space as that neighbour
// vacates. Every edge uses the same clock, including on a second filter.
function measure(list:HTMLElement,rows:()=>HTMLElement[],known?:Map<HTMLElement,Pose>) {
  const frames=new Map<HTMLElement,Pose>()
  const bounds=list.getBoundingClientRect()
  if(!bounds.width||!bounds.height)return frames
  // Work in local pixels while a command panel is itself scaling.
  const scale=parseFloat(getComputedStyle(list).height)/bounds.height
  for(const row of rows()){
    const rect=row.getBoundingClientRect()
    if(!rect.height||(!known?.has(row)&&(rect.bottom<bounds.top||rect.top>bounds.bottom)))continue
    const y=(rect.y-bounds.y)*scale
    frames.set(row,{y,height:rect.height*scale,shown:Number(getComputedStyle(row).opacity)})
    if(frames.size>=32)break
  }
  return frames
}

function trajectory(before:Map<HTMLElement,Pose>,after:Map<HTMLElement,Pose>){
  const first=[...after.keys()].find(row=>before.has(row))
  let edge=first?before.get(first)!.y:undefined
  return [...after].map(([row,to])=>{
    const previous=before.get(row)
    const shown=previous?.shown??0,y=previous?.y??edge??to.y
    edge=y+shown*to.height
    return {row,shown,dy:y-to.y}
  })
}

export function stackRows(list:HTMLElement,rows:()=>HTMLElement[],signal:AbortSignal) {
  const running=new Set<Animation>()
  function stop(){
    for(const a of running)a.cancel()
    running.clear()
  }
  signal.addEventListener('abort',stop,{once:true})
  function layout(filter:()=>void){
    if(signal.aborted||!list.isConnected||!list.animate||!motionAllowed()){stop();filter();return undefined}
    const before=measure(list,rows)
    stop()
    filter()
    const moves=trajectory(before,measure(list,rows,before))
    const distance=Math.max(0,...moves.map(m=>Math.abs(m.dy)))
    const timing={duration:Math.min(325,198+9*Math.sqrt(distance)),easing:seatCurve}
    for(const {row,shown,dy} of moves){
      if(shown===1&&Math.abs(dy)<.2)continue
      const from:Keyframe={translate:'0 '+dy+'px'},to:Keyframe={translate:'0 0'}
      if(shown<1){
        from.opacity=shown
        from.clipPath='inset(0% 0% '+100*(1-shown)+'% 0%)'
        to.opacity=1
        to.clipPath='inset(0% 0% 0% 0%)'
      }
      const a=row.animate([from,to],timing)
      a.id=shown<1?'vq-appear':'vq-move'
      running.add(a)
      watchMotion(a)
      const done=()=>running.delete(a)
      void a.finished.then(done,done)
    }
    return timing
  }
  return {layout,stop}
}
