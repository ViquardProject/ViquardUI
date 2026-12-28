import { motionAllowed } from '../../dom/preferences.js'
import { glideCurve, revealCurve, seatCurve } from '../../tokens/timing.js'
import { play, stop, reveal } from './motion.js'

const px=(x:number)=>x+'px'
const centerX=(r:DOMRect)=>r.left+r.width/2
const centerY=(r:DOMRect)=>r.top+r.height/2

export function resumeCount(out:HTMLElement,from:DOMRect,opacity:string){
  const to=out.getBoundingClientRect()
  if(!from.width||!to.width)return {transform:'scale(.46)',opacity:0}
  const x=centerX(from)-centerX(to),y=centerY(from)-centerY(to)
  return {transform:`translate(${x}px,${y}px) scale(${from.width/to.width},${from.height/to.height})`,opacity}
}

// The moving object owns no text or controls. Keep the live status and
// keyboard target in place as the accent passes between clipping containers.
export function handoff(host:HTMLElement,signal:AbortSignal) {
  let moving:HTMLElement|undefined
  function clear(){
    if(!moving)return
    stop(moving)
    moving.remove()
    moving=undefined
  }
  signal.addEventListener('abort',clear,{once:true})
  function pass(a:DOMRect,b:DOMRect,mode:'message'|'count',alpha=.8){
    if(moving){
      a=moving.getBoundingClientRect()
      alpha=Number(getComputedStyle(moving).opacity)
    }
    clear()
    if(!a.width||!b.width||!motionAllowed()||signal.aborted)return
    const shell=moving=document.createElement('i')
    shell.className='vq-crystal vc-transfer vc-transfer-'+mode
    shell.dataset.glass='accent'
    shell.setAttribute('aria-hidden','true')
    const box=host.getBoundingClientRect()
    host.append(shell)
    const dx=centerX(b)-centerX(a),dy=centerY(b)-centerY(a)
    const scale=mode==='count' ? .19 : 1
    const w=Math.max(1,b.width*scale),h=Math.max(1,b.height*scale)
    const duration=mode==='count'?192:281
    Object.assign(shell.style,{width:px(w),height:px(h),
      left:px(centerX(b)-w/2-box.left),top:px(centerY(b)-h/2-box.top)})
    const frame=(u:number,spread:number,opacity:number)=>{
      const sx=(1+(a.width/w-1)*(1-u))*(1+spread*.06)
      const sy=(1+(a.height/h-1)*(1-u))*(1-spread*.04)
      const r=Math.min(a.height*.5*(1-u)+u*h*.44,25)
      return {offset:u,opacity,borderRadius:px(r/sx)+' / '+px(r/sy),
        transform:'translate('+px(dx*(u-1))+','+px(dy*(u-1)-spread*6)+') scale('+sx+','+sy+')'}
    }
    const effect=play(shell,signal,[frame(0,0,alpha),frame(.52,1,.94),frame(.84,.48,.82),frame(1,0,0)],duration,seatCurve)
    if(effect)void effect.finished.then(()=>{if(moving===shell)clear()},()=>{})
    else clear()
  }
  return Object.assign(pass,{stop:clear,current:()=>moving})
}

// A changed label is revealed from the edge nearest its selection. Sample
// the composed mask on reversal, without moving the target's real hit area.
export function unfold(el:HTMLElement,anchor:HTMLElement,signal:AbortSignal) {
  if(!motionAllowed()||signal.aborted)return
  const a=anchor.getBoundingClientRect(),r=el.getBoundingClientRect()
  if(!r.width||!r.height)return
  const dx=centerX(a)-centerX(r),dy=centerY(a)-centerY(r)
  const horizontal=Math.abs(dx)>Math.abs(dy)
  const mask=horizontal?(dx<0?'5% 48% 5% 0%':'5% 0% 5% 48%'):(dy<0?'0% 4% 48% 4%':'48% 4% 0% 4%')
  const style=getComputedStyle(el)
  const continuing=style.clipPath!=='none'
  const origin=continuing?style.clipPath:'inset('+mask+' round 18px)'
  const step=(n:number)=>px(Math.sign(n)*Math.min(10,Math.abs(n)*.19))
  const translate=continuing?style.translate:step(dx)+' '+step(dy)
  play(el,signal,[{clipPath:origin,translate,opacity:continuing?style.opacity:.3},
    {clipPath:'inset(-6% -4% -6% -4% round 0px)',translate:'0 0',opacity:1}],245,glideCurve)
}

// Compatible path commands keep each stroke continuous across the toggle.
// SVG's d attribute always has its final accessible, non-animated fallback.
const shapes={
  play:'M6 3L6 12L6 21M6 3L20 12L6 21',
  pause:'M8 4L8 12L8 20M16 4L16 12L16 20',
  copy:'M8 8L20 8L20 21L8 21L8 8M4 16L4 3L15 3',
  check:'M4 13L6 15L7 16L8 17L9 18M9 18L14 13L20 7'
}

export function glyph(button:Element,signal:AbortSignal,from:keyof typeof shapes,to:keyof typeof shapes) {
  const path=button.querySelector('svg path')!
  const key=(s:string)=>'path("'+s+'")'
  const present=getComputedStyle(path).getPropertyValue('d')
  const start=path.hasAttribute('data-stroke')&&present.startsWith('path(')?present:key(shapes[from])
  stop(path)
  path.setAttribute('d',shapes[to])
  path.setAttribute('data-stroke','')
  if(!motionAllowed()||signal.aborted)return
  if(!CSS.supports('d',key(shapes[to])))return reveal(path,signal,0,2)
  play(path,signal,[{d:start},{d:key(shapes[to])}],208,revealCurve)
}

// A manual extension can move the bar away from its current position.
// Join the real countdown at the future value on the same clock so the
// amount of time left never includes an extra animation delay.
export function meterMotion(meter:HTMLElement,signal:AbortSignal,remaining:number,total:number,
  running:boolean,resume:boolean,adjust:boolean) {
  const value=remaining/total
  const scale=(u:number)=>'scaleX('+u+')'
  const shown=adjust?getComputedStyle(meter).transform:'none'
  meter.style.transform=scale(value)
  if(running&&!resume)return
  stop(meter)
  if(!motionAllowed()||signal.aborted)return
  const from=shown==='none'?value:new DOMMatrixReadOnly(shown).a
  const distance=Math.abs(from-value)
  const duration=142+112*Math.sqrt(distance)
  if(!running){
    if(distance>.002)play(meter,signal,[{transform:shown},{transform:scale(value)}],duration,seatCurve)
    return
  }
  const frames:Keyframe[]=[{transform:scale(value)},{transform:scale(0)}]
  if(distance>.002&&remaining>duration){
    frames[0]={offset:duration/remaining,transform:scale((remaining-duration)/total)}
    frames.unshift({transform:shown,easing:seatCurve})
  }
  play(meter,signal,frames,remaining,'linear')
}
