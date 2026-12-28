import { glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { backdropLens } from '../shared/facet.js'

// Cubic-bezier(a,0,b,1) evaluated on elapsed time. Invert x before
// evaluating y so the lift and the optical projection share a clock.
export function progress(t:number,a:number,b:number) {
  if(t<=0||t>=1)return t<=0?0:1
  let lo=0,hi=1,u=t
  for(let i=0;i<12;i++){
    const v=1-u
    const x=u*(3*v*(a*v+b*u)+u*u)
    if(x<t)lo=u
    else hi=u
    u=(hi+lo)/2
  }
  return u*u*(3-2*u)
}

// Least squares on pressOff.outerWidthPt in switch-motion.json, normalized
// by the steady increase (56.7 - 36.6). The contact radius of each control
// sets its own amplitude. Translation never uses the lift curve.
export function liftAt(ms:number) {
  const peak=23.4/20.1
  if(ms<153)return peak*progress(ms/153,.41,.279)
  return peak+(1-peak)*progress((ms-153)/142,.203,.763)
}

// Even a tap that ends before the first paint has a short lift. Keep
// both branches continuous when releasing or re-grabbing mid-flight.
function settle(elapsed:number,from:number) {
  if(from>=.48)return from*(1-progress(elapsed/224,.32,.495))
  if(elapsed<72)return from+(.68-from)*progress(elapsed/72,.41,.279)
  return .68*(1-progress((elapsed-72)/152,.32,.495))
}

type Projection=(sx:number,sy:number)=>void
type Shape={x:number;y:number;vx:number;vy:number;level:number}
const properties=['transform','--vq-ray-x','--vq-ray-y','--vc-glint','--vc-lift','--vc-margin']

function project(node:HTMLElement,kind:string,s:Shape,draw?:Projection) {
  const dial=kind==='dial', chart=kind==='chart'
  const gain=dial ? .033 : chart ? .53 : .102
  const size=1+gain*s.level
  const vx=Math.tanh(s.vx/.78),vy=Math.tanh(s.vy/.78)
  const stretch=Math.min(1,Math.hypot(vx,vy))*(dial ? .022 : chart ? .115 : .083)*Math.min(1,s.level*2)
  const angle=Math.atan2(vy,vx),cos=Math.cos(angle),sin=Math.sin(angle)
  const sx=size+stretch*(cos*cos-.42*sin*sin),sy=size+stretch*(sin*sin-.42*cos*cos)
  const shear=stretch*1.42*cos*sin
  const x=50+31*s.x+14*vx,y=50+31*s.y+14*vy
  const mix=Math.min(1,s.level), style=node.style
  style.transform=`matrix(${sx},${shear},${shear},${sy},0,0)`
  style.setProperty('--vq-ray-x',(22+(x-22)*mix).toFixed(2)+'%')
  style.setProperty('--vq-ray-y',(14+(y-14)*mix).toFixed(2)+'%')
  style.setProperty('--vc-glint',Math.atan2(y-82,x-50)+'rad')
  style.setProperty('--vc-lift',mix.toFixed(3))
  if(kind==='compare')style.setProperty('--vc-margin',Math.max(21,19*sx+1)+'px')
  draw?.(sx,sy)
}

export function lift(node:HTMLElement,kind:string,signal:AbortSignal,draw?:Projection) {
  const pose={x:0,y:0,vx:0,vy:0,level:0}
  let frame=0,start=0,last=0,from=0,held=false
  let release:(()=>void)|undefined
  function clear() {
    cancelFrame(frame)
    frame=pose.level=pose.vx=pose.vy=last=0
    held=false
    release?.()
    release=undefined
    for(const prop of properties)node.style.removeProperty(prop)
    node.removeAttribute('data-lift')
    draw?.(1,1)
  }
  function tick(now:number) {
    frame=0
    const elapsed=Math.max(0,now-start)
    if(!node.isConnected||(!held&&elapsed>=224))return clear()
    const decay=Math.exp(-Math.max(0,now-last)/52)
    pose.level=held?from+(1-from)*liftAt(elapsed):settle(elapsed,from)
    project(node,kind,{...pose,vx:pose.vx*decay,vy:pose.vy*decay},draw)
    if(!held||elapsed<295||decay>.001)frame=requestFrame(tick)
  }
  function engage(active:boolean) {
    if(signal.aborted||!glassAllowed())return clear()
    if(active&&!release&&kind!=='compare'&&document.documentElement.dataset.tier==='L2'){
      release=backdropLens(node,new DOMRect(0,0,node.offsetWidth,node.offsetHeight))
    }
    if(active)node.setAttribute('data-lift','')
    if(!active&&!held)return
    held=active
    from=pose.level
    start=performance.now()
    frame||=requestFrame(tick)
  }
  function aim(x:number,y:number,dx:number,dy:number) {
    if(!held)return
    const now=performance.now(),dt=Math.max(4,now-last)
    const q=Math.exp(-dt/34)
    pose.vx=q*pose.vx+(1-q)*dx/dt
    pose.vy=q*pose.vy+(1-q)*dy/dt
    pose.x=x;pose.y=y
    last=now
    frame||=requestFrame(tick)
  }
  watchPreferences(()=>{
    if(!glassAllowed())clear()
    else if(document.documentElement.dataset.tier!=='L2'){release?.();release=undefined}
  },signal)
  signal.addEventListener('abort',clear,{once:true})
  return {engage,aim,clear}
}
