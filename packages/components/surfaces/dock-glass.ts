import { clamp } from '../../core/geometry.js'
import { glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { cancelFrame, requestFrame } from '../../dom/scheduler.js'
import { backdropLens } from '../shared/facet.js'

// The incident direction follows the moving shoulder, including on a
// reversal. Work in toolbar coordinates so scrolling cannot steer the rim.
function incidence() {
  let previous=0, stamp=-Infinity, lean=0
  return (x:number,width:number)=>{
    const now=performance.now(), dt=now-stamp
    if(dt>200 || document.documentElement.dataset.theme==='dark') lean=0
    else if(dt>0) {
      const target=14*Math.tanh(1.5*(x-previous)/dt)
      lean+=(target-lean)*(1-Math.exp(-dt/43))
      if(Math.abs(lean)<.06)lean=0
    }
    stamp=now
    previous=x
    return {ray:(22+56*clamp(x/width)+lean).toFixed(2)+'%',settling:lean!==0}
  }
}

// Keep the curved edge registered to the toolbar, including while still.
// The compositor samples the live icons below the cursor. Only the normal
// field is cached, so moving the lens never replays a bitmap of the icons.
export function dockGlass(toolbar:HTMLElement, lens:HTMLElement, buttons:HTMLButtonElement[],
  moving:()=>boolean, signal:AbortSignal) {
  const light=incidence()
  let release:ReturnType<typeof backdropLens>
  let width=0, height=0, frame=0, visible=!window.IntersectionObserver
  const refresh=()=>{
    const enabled=visible && !signal.aborted && glassAllowed()
    const mapped=enabled && document.documentElement.dataset.tier==='L2'
    const w=mapped ? lens.offsetWidth : 0, h=mapped ? lens.offsetHeight : 0
    if(w!==width || h!==height) {
      release?.()
      width=w; height=h
      release=w && h ? backdropLens(lens,new DOMRect(0,0,w,h),'dock') : undefined
    }
    toolbar.toggleAttribute('data-vq-optical',enabled)
    if(enabled) sample()
    else {
      cancelFrame(frame)
      frame=0
      for(const b of buttons) b.style.removeProperty('--vq-coverage')
      lens.style.removeProperty('--vq-dock-ray')
    }
  }
  // Moving ink is a continuous function of the visible footprint, independent
  // of which page is committed. The buttons and their hit boxes never move.
  function sample() {
    cancelFrame(frame)
    frame=0
    if(!visible || signal.aborted || !glassAllowed())return
    const box=lens.getBoundingClientRect(), bar=toolbar.getBoundingClientRect()
    if(!box.width || !bar.width)return
    const x=box.left+box.width/2, y=box.top+box.height/2
    const coverage=buttons.map(button=>{
      const b=button.getBoundingClientRect()
      const distance=Math.hypot(x-b.x-b.width/2,y-b.y-b.height/2)
      const u=clamp((box.width/2 + 13 - distance)/26)
      return (u*u*(3-2*u)).toFixed(3)
    })
    buttons.forEach((b,i)=>b.style.setProperty('--vq-coverage',coverage[i]!))
    const {ray,settling}=light(x-bar.left,bar.width)
    lens.style.setProperty('--vq-dock-ray',ray)
    if(moving() || (settling && !toolbar.hasAttribute('data-tracking')))frame=requestFrame(sample)
  }
  const view=window.IntersectionObserver && new IntersectionObserver(entries=>{
    visible=entries[entries.length-1]!.isIntersecting
    refresh()
  })
  const size=window.ResizeObserver && new ResizeObserver(refresh)
  view?.observe(toolbar)
  size?.observe(toolbar)
  size?.observe(lens)
  watchPreferences(refresh,signal)
  signal.addEventListener('abort',()=>{view?.disconnect();size?.disconnect();refresh()},{once:true})
  refresh()
  return sample
}
