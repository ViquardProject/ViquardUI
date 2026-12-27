import { clamp } from '../../core/geometry.js'
import { motionAllowed, watchMotion } from '../../dom/preferences.js'

/** 1 ms least-squares fit to motion.dockTravel (20.5 rad/s, ζ=.96).
 * Velocity is signed travel distances per second. The tangent at handoff
 * follows the finger. Saturate only the excess velocity nearest a stop. */
export function trajectory(speed=0) {
  const v=clamp(speed,-2,12)
  const p=Math.max(v,0)/3, segment=Math.min(3,Math.floor(p))
  function interpolate(values:number[]) {
    const a=values[segment]!, b=values[segment+1]!
    return a+(b-a)*(p-segment)
  }
  const duration=312
  const x1=interpolate([.182,.201,.225,.25,.249])
  const y1=v*duration*x1/1000
  const x2=interpolate([.153,.167,.211,.306,.428])
  const y2=interpolate([1,1,1,.994,.981])
  const bezier=(t:number,a:number,b:number)=>t*(3*(1-t)*((1-t)*a+t*b)+t*t)
  function at(time:number) {
    if(time<=0||time>=1) return clamp(time)
    let low=0, high=1
    for(let i=0;i<18;i++) {
      const t=(low+high)/2
      if(bezier(t,x1,x2)<time) low=t
      else high=t
    }
    return bezier((low+high)/2,y1,y2)
  }
  return {duration,easing:'cubic-bezier('+[x1,y1,x2,y2].join(',')+')',at}
}

export const morph={duration:210,easing:'cubic-bezier(.185,0,.117,1)'}

/** Cancellation never lets an old completion callback clear a newer transition. */
export function playback(signal:AbortSignal) {
  let run:Animation|undefined
  const stop=()=>{
    const previous=run
    run=undefined
    previous?.cancel()
  }
  signal.addEventListener('abort',stop,{once:true})
  function start(node:HTMLElement,frames:Keyframe[],timing=morph,complete?:()=>void) {
    stop()
    if(signal.aborted) return
    if(!motionAllowed()||!node.isConnected||!node.animate) return complete?.()
    const animation=run=node.animate(frames,timing)
    watchMotion(animation)
    const done=()=>{
      if(animation!==run) return
      run=undefined
      complete?.()
    }
    void animation.finished.then(done,done)
  }
  return {start,stop,active:()=>!!run}
}

// Use the local clock for all samples and decay a held pointer to zero.
export function velocity(origin:number) {
  let previous=origin, ms=performance.now(), speed=0
  return (point:number)=>{
    const now=performance.now()
    const elapsed=now-ms
    if(point!==previous) {
      const blend=clamp(elapsed/36,.28,1)
      speed=(1-blend)*speed+blend*(point-previous)/Math.max(8,elapsed)
      previous=point
      ms=now
    }
    return speed*clamp(1-(now-ms-12)/68)
  }
}
