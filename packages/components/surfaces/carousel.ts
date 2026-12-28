import { clamp } from '../../core/geometry.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { interruption, motionAllowed } from '../../dom/preferences.js'
import { exchange } from './exchange.js'
import { emit, listen, part, settled } from './model.js'
import { trajectory, velocity } from './motion.js'

// Unwrapped position means reversing across the last/first seam needs
// neither a duplicate image nor an invisible jump between animations.
function reel(root:HTMLElement,slides:HTMLElement,signal:AbortSignal) {
  const images=[...slides.children] as HTMLElement[]
  const titles=[...part(root,'output').children] as HTMLElement[]
  const change=exchange(signal)
  const count=images.length
  const wrap=(index:number)=>(index%count+count)%count
  let target=titles.findIndex(el=>!el.hidden)
  let position=target, speed=0, frame=0
  const watch=interruption(()=>finish())
  function draw(next:number,dir:number) {
    position=next
    const base=Math.floor(next), f=next-base
    const left=wrap(base),right=f?wrap(base+1):left
    images.forEach((image,i)=>{
      const show=i===left||i===right
      if(image.hidden===show) image.hidden=!show
      if(!show) return
      if(image.inert!==(i!==wrap(target))) image.inert=i!==wrap(target)
      image.style.translate=f ? ((i===left?-f:1-f)*dir*100)+'%' : ''
    })
    if(!signal.aborted)slides.nextElementSibling?.dispatchEvent(new Event('vq-material-frame',{bubbles:true}))
  }
  function stop() {
    if(frame) cancelFrame(frame)
    watch.disconnect()
    frame=0
    speed=0
  }
  function finish() { stop(); draw(target,1); settled(root,signal) }
  function move(next:number,dir:number,rate=speed) {
    const start=position,distance=next-start,old=target
    stop()
    target=next
    if(wrap(old)!==wrap(next)) {
      change(titles[wrap(old)]!,titles[wrap(next)]!,next-old)
      emit(root,'slide',String(wrap(next)))
    }
    if(signal.aborted||!motionAllowed()||Math.abs(distance)<.001) return finish()
    const curve=trajectory(rate/distance)
    const origin=performance.now()
    let last=origin
    function tick(now:number) {
      if(!root.isConnected||now-origin>=curve.duration) return finish()
      const next=start+distance*curve.at((now-origin)/curve.duration)
      speed=(next-position)*1000/Math.max(now-last,1)
      last=now
      draw(next,dir)
      frame=requestFrame(tick)
    }
    watch.start()
    frame=requestFrame(tick)
  }
  signal.addEventListener('abort',finish,{once:true})
  return {count,wrap,move,stop,draw,target:()=>target,position:()=>position}
}

function drag(slides:HTMLElement,signal:AbortSignal,track:ReturnType<typeof reel>,direction:()=>number) {
  function begin(e:PointerEvent) {
    const width=Math.max(1,slides.getBoundingClientRect().width)
    const x=e.clientX,y=e.clientY,dir=direction(),start=track.position()
    const speed=velocity(x)
    let locked=false
    function update(p:PointerEvent) {
      const delta=(x-p.clientX)*dir
      if(!locked&&Math.abs(delta)>Math.max(4,Math.abs(p.clientY-y))) locked=true
      const rate=-speed(p.clientX)*dir*1000/width
      if(locked) track.draw(start+clamp(delta/width,-1,1),dir)
      return {delta,rate,locked}
    }
    track.stop()
    slides.setPointerCapture(e.pointerId)
    return {id:e.pointerId,update,dir,width}
  }
  let grip:ReturnType<typeof begin>|undefined
  function release() {
    if(!grip) return
    const id=grip.id
    grip=undefined
    if(slides.hasPointerCapture(id)) slides.releasePointerCapture(id)
  }
  function cancel() {
    if(!grip) return
    release()
    track.move(track.target(),direction(),0)
  }
  slides.addEventListener('pointerdown',e=>{
    if(e.isPrimary&&e.button===0&&!grip) grip=begin(e)
  },{signal})
  slides.addEventListener('pointermove',e=>{ if(grip?.id===e.pointerId) grip.update(e) },{signal})
  slides.addEventListener('pointerup',e=>{
    if(grip?.id!==e.pointerId) return
    const {dir,width}=grip
    const {delta,rate,locked}=grip.update(e)
    release()
    const flick=Math.abs(delta)>10&&Math.abs(rate)>.9
    const shift=locked&&(flick||Math.abs(delta)>Math.max(26,width*.18))
    const sign=Math.sign(flick?rate:delta)
    const dest=shift?Math.round(track.position()+sign*.4):track.target()
    track.move(dest,dir,locked?rate:0)
  },{signal})
  for(const type of ['lostpointercapture','pointercancel'] as const)
    slides.addEventListener(type,e=>{ if(grip?.id===e.pointerId) cancel() },{signal})
  window.addEventListener('blur',cancel,{signal})
  window.addEventListener('resize',cancel,{signal})
  document.addEventListener('visibilitychange',()=>{ if(document.hidden) cancel() },{signal})
  signal.addEventListener('abort',release,{once:true})
  return release
}

export function carousel(root:HTMLElement,signal:AbortSignal) {
  const slides=part(root,'[data-slides]')
  const track=reel(root,slides,signal)
  const dir=()=>getComputedStyle(root).direction==='rtl'?-1:1
  if(track.count===1) {
    for(const button of root.querySelectorAll('button')) button.disabled=true
    return
  }
  const release=drag(slides,signal,track,dir)
  function step(by:number,button?:HTMLButtonElement) {
    // WebKit can leave focus outside the carousel after a pointer click.
    // Keep subsequent arrow keys on the control that advanced the slide.
    button?.focus({preventScroll:true})
    release()
    track.move(track.target()+by,dir())
  }
  listen(root,'[data-back]',signal,button=>step(-1,button))
  listen(root,'[data-ahead]',signal,button=>step(1,button))
  root.addEventListener('keydown',e=>{
    if(e.isComposing||e.ctrlKey||e.metaKey||e.altKey) return
    const index=track.wrap(track.target())
    const by={ArrowLeft:-dir(),ArrowRight:dir(),Home:-index,End:track.count-index-1}[e.key]
    if(by===undefined) return
    e.preventDefault()
    step(by)
  },{signal})
}
