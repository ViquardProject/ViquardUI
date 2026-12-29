import { motionPlan, visibleBox } from '../../dom/transitions.js'
import { revealCurve } from '../../tokens/timing.js'
import { clamp } from '../../core/geometry.js'
import { rubber } from '../../core/elastic.js'
import { motionAllowed } from '../../dom/preferences.js'
import { dockGlass } from './dock-glass.js'
import { cancelFrame, requestFrame } from '../../dom/scheduler.js'
import { exchange } from './exchange.js'
import { emit, part } from './model.js'
import { playback, trajectory, velocity } from './motion.js'

function center(node:HTMLElement) {
  const r=node.getBoundingClientRect()
  return {x:r.x+r.width/2,y:r.y+r.height/2,width:r.width,height:r.height,left:r.left,top:r.top}
}

function selection(root:HTMLElement,toolbar:HTMLElement,buttons:HTMLButtonElement[],signal:AbortSignal) {
  const pages=part(root,'[data-pages]')
  const lens=part(toolbar,'[data-cursor]')
  const slide=playback(signal), content=exchange(signal)
  const sample=dockGlass(toolbar,lens,buttons,slide.active,signal)
  let index=buttons.findIndex(b=>b.getAttribute('aria-pressed')==='true')
  pages.setAttribute('aria-live','polite')
  function show(i:number,rate=0) {
    const delta=i-index, button=buttons[i]!
    if(!delta && slide.active()) return
    const from=center(lens), tracking=toolbar.hasAttribute('data-tracking')
    slide.stop()
    lens.style.removeProperty('transform')
    toolbar.removeAttribute('data-tracking')
    if(delta) {
      const old=buttons[index]!
      old.setAttribute('aria-pressed','false')
      old.tabIndex=-1
      const previous=pages.children[index] as HTMLElement
      button.setAttribute('aria-pressed','true')
      button.tabIndex=0
      button.prepend(lens)
      const page=pages.children[i] as HTMLElement
      content(previous,page)
      index=i
    }
    const to=center(lens), dx=from.x-to.x,dy=from.y-to.y
    const distance=Math.hypot(dx,dy)
    const plan=motionPlan('selection',from,to,tracking?undefined:toolbar.getBoundingClientRect())
    const follow=tracking && plan.mode==='fade' && visibleBox(from)
    if(plan.mode==='fade' && !follow) {
      slide.start(lens,[{opacity:.68},{opacity:1}],{duration:plan.duration,easing:revealCurve},sample)
    } else if(plan.mode==='move'||follow) {
      const gain=Math.min(.25,distance/430)
      const frame=(u:number,lift=0)=>{
        const h=lift*gain
        const sx=1+(from.width/to.width-1)*(1-u)+h
        const sy=1+(from.height/to.height-1)*(1-u)-.31*h
        return {offset:u,transform:'translate('+dx*(1-u)+'px,'+dy*(1-u)+'px) scale('+sx+','+sy+')'}
      }
      const speed=rate&&Math.abs(dx)>1?-1000*rate/dx:0
      slide.start(lens,[frame(0),frame(.44,1),frame(.85,.38),frame(1)],trajectory(speed),sample)
    }
    sample()
    if(delta) emit(root,'select',button.dataset.value ?? '')
  }
  return {toolbar,lens,show,sample,stop:slide.stop,active:()=>index}
}

type Box=ReturnType<typeof center>

// A touch can begin several cells away from the selection. Bridge that
// distance once, preserving the contact point on an already moving lens.
// Only the lens stretches at an end stop; selection uses the bounded x.
function follow(control:ReturnType<typeof selection>,start:Box,glass:Box,direct:boolean,contact:number) {
  const {lens,sample}=control
  const launch=performance.now(),curve=trajectory()
  const distance=Math.abs(glass.x-contact)
  let frame=0,goal=glass.x,travel=0,edge=0,bend=0,last=launch
  const rate=velocity(glass.x)
  function paint(now:number) {
    frame=0
    const age=Math.max(0,now-launch)
    const enabled=motionAllowed()
    const arrival=direct||!enabled ? 1 : curve.at(age/(136+Math.min(58,distance*.4)))
    const amount=enabled ? curve.at(age/158) : 0
    const x=glass.x+(goal-glass.x)*arrival
    travel=rate(x)
    // Speed changes the curvature even during a direct grab. Unload
    // gradually as the finger pauses or reverses, keeping the area stable.
    const target=enabled ? .12*Math.tanh(Math.abs(travel)*1.3)+.042*edge : 0
    bend+=(target-bend)*(1-Math.exp(-Math.max(0,now-last)/39))
    last=Math.max(now,last)
    const sx=1+(glass.width/start.width-1)*(1-amount)+amount*(.103+bend)
    const sy=1+(glass.height/start.height-1)*(1-amount)+amount*(.103-.72*bend)
    const dy=(glass.y-start.y)*(1-arrival)
    lens.style.transform='translate('+(x-start.x)+'px,'+dy+'px) scale('+sx+','+sy+')'
    sample()
    if(enabled&&(amount<1||arrival<1||Math.abs(travel)>.001||Math.abs(target-bend)>.0004))frame=requestFrame(paint)
  }
  return {
    update(x:number,over:number) {
      const pull=motionAllowed()?rubber(over,9,.62):0
      edge=Math.abs(pull)/9
      goal=x+pull
      cancelFrame(frame)
      paint(performance.now())
    },
    stop(){cancelFrame(frame);return travel}
  }
}

function geometry(buttons:HTMLButtonElement[],index:number) {
  const row=buttons.map((b,i)=>({...center(b),i})),start=row[index]!
  if(row.length<2||row.some(p=>Math.abs(p.y-start.y)>=1))return
  return {row,start,min:Math.min(...row.map(p=>p.x)),max:Math.max(...row.map(p=>p.x))}
}

function grab(buttons:HTMLButtonElement[],control:ReturnType<typeof selection>,e:PointerEvent,button:HTMLButtonElement) {
  let moved=false, following:ReturnType<typeof follow>|undefined
  const layout=geometry(buttons,control.active())
  if(!layout)return
  const {row,start,min,max}=layout
  const glass=center(control.lens)
  const caught=Math.abs(e.clientX-glass.x)<=glass.width/2
  const offset=caught?e.clientX-glass.x:0
  function lift(contact:number) {
    const current=center(control.lens)
    control.stop()
    control.toolbar.setAttribute('data-tracking','')
    following=follow(control,start,current,caught,contact)
    if(caught) following.update(glass.x,0)
  }
  if(caught)lift(glass.x)
  function move(point:PointerEvent) {
    if(!moved&&Math.abs(point.clientX-e.clientX)>Math.max(5,Math.abs(point.clientY-e.clientY))) {
      moved=true
      if(!following)lift(point.clientX-offset)
    }
    const x=clamp(point.clientX-offset,min,max)
    if(moved)following?.update(x,point.clientX-offset-x)
    return row.reduce((best,p)=>Math.abs(p.x-x)<Math.abs(best.x-x)?p:best).i
  }
  button.setPointerCapture(e.pointerId)
  return {id:e.pointerId, move, dragged:()=>moved, release() {
    const speed=following?.stop()??0
    if(button.hasPointerCapture(e.pointerId))button.releasePointerCapture(e.pointerId)
    return speed
  }}
}

function scrub(toolbar:HTMLElement,buttons:HTMLButtonElement[],signal:AbortSignal,control:ReturnType<typeof selection>) {
  let suppress=false,grip:ReturnType<typeof grab>
  function release() {
    const last=grip
    grip=undefined
    if(!last)return 0
    suppress=last.dragged()
    return last.release()
  }
  function cancel() {
    if(!grip) return
    release()
    suppress=true
    if(control.lens.style.transform)control.show(control.active())
  }
  toolbar.addEventListener('pointerdown',e=>{
    const button=e.target instanceof Element?e.target.closest('button'):null
    if(e.button||!e.isPrimary||grip||!button) return
    suppress=false
    grip=grab(buttons,control,e,button)
  },{signal})
  toolbar.addEventListener('pointermove',e=>{ if(grip?.id===e.pointerId) grip.move(e) },{signal})
  toolbar.addEventListener('pointerup',e=>{
    if(grip?.id!==e.pointerId) return
    const i=grip.move(e)
    const speed=release()
    if(suppress) { buttons[i]!.focus({preventScroll:true}); control.show(i,speed) }
    else if(control.lens.style.transform)control.show(control.active())
  },{signal})
  for(const event of ['pointercancel','lostpointercapture'] as const)
    toolbar.addEventListener(event,e=>{ if(grip?.id===e.pointerId) cancel() },{signal})
  window.addEventListener('blur',cancel,{signal})
  window.addEventListener('resize',cancel,{signal})
  toolbar.addEventListener('keydown',e=>{if(e.key==='Escape'&&grip){e.preventDefault();suppress=true;cancel()}},{signal})
  signal.addEventListener('abort',cancel,{once:true})
  return {release,suppress:()=>suppress}
}

export function dock(root:HTMLElement,signal:AbortSignal) {
  const toolbar=part(root,'[role=toolbar]')
  const buttons=[...toolbar.querySelectorAll('button')]
  const control=selection(root,toolbar,buttons,signal)
  const drag=scrub(toolbar,buttons,signal,control)
  buttons.forEach((button,i)=>{
    button.addEventListener('click',e=>{ if(!e.detail||!drag.suppress()) control.show(i) },{signal})
    button.addEventListener('keydown',e=>{
      const direction=getComputedStyle(root).direction==='rtl'?-1:1
      const to={ArrowLeft:i-direction,ArrowRight:i+direction,Home:0,End:buttons.length-1}[e.key]
      if(to===undefined) return
      e.preventDefault()
      drag.release()
      const index=(to+buttons.length)%buttons.length
      buttons[index]!.focus()
      control.show(index)
    },{signal})
  })
}
