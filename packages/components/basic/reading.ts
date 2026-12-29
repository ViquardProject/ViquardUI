import { transferTables } from '../../core/optics.js'
import type { GlassScene } from '../shared/scene.js'

// Estimate the colour *after* CSS blur. Three Gaussian quadrature samples
// per axis have weights 1:4:1 at ±√3σ and the centre. Blur display RGB
// first, then convert the result to linear light for the contrast test.
function diffused(source:ImageData,x:number,y:number,dx:number,dy:number,linear:Float32Array) {
  const {width,height,data}=source
  let r=0,g=0,b=0
  for(let row=-1;row<=1;row++) {
    const v=Math.max(0,Math.min(height-1,Math.round(y+row*dy)))
    for(let col=-1;col<=1;col++) {
      const u=Math.max(0,Math.min(width-1,Math.round(x+col*dx)))
      const i=4*(v*width+u), weight=(row ? 1 : 4)*(col ? 1 : 4)
      r+=data[i]!*weight
      g+=data[i+1]!*weight
      b+=data[i+2]!*weight
    }
  }
  return .2126*linear[Math.round(r/36)]!+.7152*linear[Math.round(g/36)]!+.0722*linear[Math.round(b/36)]!
}

// Compare the contrast of both inks in linear light. Average log contrast
// keeps a few specular peaks from turning the whole caption dark. A small
// dead band prevents a change of polarity on every drag or resize frame.
export function readingLight({source,card,crop,zoom}:GlassScene, box:DOMRect, previous?:string, group?:string,blur=0) {
  const {linear}=transferTables()
  const {width,height,data}=source
  const sx=width/(card.width*zoom), sy=height/card.height
  const left=box.left-card.left+card.width*(zoom-1)*crop
  const top=box.top-card.top
  let log=0, light=0, dark=0, peak=0, floor=1
  const cols=17, rows=9
  for(let row=0;row<rows;row++) {
    const y=Math.floor((top+box.height*(.14+.72*row/(rows-1)))*sy)
    for(let col=0;col<cols;col++) {
      const x=Math.floor((left+box.width*(.07+.86*col/(cols-1)))*sx)
      const i=4*(Math.max(0,Math.min(height-1,y))*width+Math.max(0,Math.min(width-1,x)))
      const l=blur ? diffused(source,x,y,Math.sqrt(3)*blur*sx,Math.sqrt(3)*blur*sy,linear) :
        .2126*linear[data[i]!]!+.7152*linear[data[i+1]!]!+.0722*linear[data[i+2]!]!
      log+=Math.log(l+.05)
      peak=Math.max(peak,l)
      floor=Math.min(floor,l)
      if(l>.31)light++
      if(l<.14)dark++
    }
  }
  // In the ambiguous midtones keep adjacent small dock captions alike.
  // Reverse an individual caption when its backdrop clearly differs.
  const middle=group==='white' ? .32 : group==='black' ? .17 : Math.sqrt(.05*1.05)
  const threshold=middle+(previous==='white' ? .015 : previous==='black' ? -.015 : 0)
  return {tone:Math.exp(log/(cols*rows))<threshold ? 'white' : 'black',detail:Math.min(light,dark)>=4,peak,floor}
}

// A reading surface has one foreground polarity. Native brightness can't
// lift black, so reserve dark text for backdrops with a usable shadow floor.
export function panelLight(sample:ReturnType<typeof readingLight>) {
  const {tone,detail,peak,floor}=sample
  const next=detail || floor<.11 ? 'white' : tone
  const correct=next==='white' ? peak>.145 : floor<.24
  return {tone:next,detail:detail || correct}
}

function exposure(ink:string,{peak,floor}:ReturnType<typeof readingLight>) {
  return ink==='white' ? Math.min(1,Math.pow(.145/Math.max(.01,peak),.45)) :
    Math.min(1.55,Math.max(1,Math.pow(.24/Math.max(.01,floor),.45)))
}

// Geometry and scene pixels are cached while the user adjusts diffusion.
// Interpolate these three exposures in CSS without re-rendering the rim.
function panelExposure(scene:GlassScene,box:DOMRect,ink:string,sample:ReturnType<typeof readingLight>) {
  const raw=exposure(ink,sample)
  const soft=exposure(ink,readingLight(scene,box,undefined,undefined,10))
  const full=exposure(ink,readingLight(scene,box,undefined,undefined,20))
  return `calc(${raw.toFixed(4)} + ${(soft-raw).toFixed(4)} * var(--vq-soft-blur,1) + ${(full-soft).toFixed(4)} * var(--vq-full-blur,0))`
}

function apply(el:HTMLElement,scene:GlassScene,box:DOMRect,group?:string) {
  if(el.matches('[data-glass=accent]:not(button),.vq-sf-postcard *'))return
  const sample=readingLight(scene,box,el.dataset.vqTone,group)
  const reading=el.matches('.vq-sf > [data-glass=panel],.vq-notice,.vq-nav-route')
  const {tone:next,detail}=reading ? panelLight(sample) : sample
  if(el.dataset.vqTone!==next)el.dataset.vqTone=next
  el.toggleAttribute('data-vq-detail',detail)
  // A native-only fallback responds to the sampled range of the actual
  // artwork. Leave already-legible content at its original exposure.
  if(detail && !document.documentElement.hasAttribute('data-backdrop-tone')) {
    const gain=reading ? panelExposure(scene,box,next,sample) : exposure(next,sample).toFixed(3)
    el.style.setProperty('--vq-exposure',gain)
  } else el.style.removeProperty('--vq-exposure')
}

// Sample the occupied part of a line, without accessing text nodes, input
// values or text metrics. A single photograph can contain sky and shadow.
function line(box:DOMRect,rtl:boolean,top=false) {
  const width=Math.min(box.width,top ? 80 : 174)
  return new DOMRect(rtl ? box.right-width : box.x,box.y,width,top ? Math.min(23,box.height) : box.height)
}

export function adaptInk(el:HTMLElement,scene:GlassScene,box:DOMRect) {
  apply(el,scene,box)
  const targets:HTMLElement[]=[]
  const dock=el.matches('.vq-nav-dock')
  if(dock) {
    const labels=el.querySelectorAll<HTMLElement>(':scope > a > [data-vq-sample],:scope > button > [data-vq-sample]')
    const copies=el.querySelectorAll<HTMLElement>('.vq-nav-face .vq-nav-print > span')
    const rects=Array.from(labels,n=>n.getBoundingClientRect())
    labels.forEach((label,i)=>{
      const b=rects[i]!
      if(!b.width||!b.height)return
      const w=Math.min(44,b.width)
      const region=new DOMRect(b.x+(b.width-w)/2,b.y,w,b.height)
      const group=el.dataset.vqTone
      apply(label,scene,region,group)
      targets.push(label)
      const copy=copies[i]
      if(copy) {
        apply(copy,scene,region,group)
        targets.push(copy)
      }
    })
  } else if(el.matches('.vq-field')) {
    const label=el.closest<HTMLElement>('.vq-data-field')
    if(label) {
      apply(label,scene,line(label.getBoundingClientRect(),label.matches(':dir(rtl)'),true))
      targets.push(label)
    }
  }
  return targets
}

export function clearInk(el:HTMLElement,targets?:HTMLElement[]) {
  for(const node of [el,...targets??[]]) {
    node.removeAttribute('data-vq-tone')
    node.removeAttribute('data-vq-detail')
    node.style.removeProperty('--vq-exposure')
  }
}

export function readingList(root:HTMLElement,scene:GlassScene) {
  const port=root.querySelector<HTMLElement>(':is(.vq-nav-browse,.vq-nav-audio) > .vq-nav-scroll')
  if(!port)return
  const rtl=port.matches(':dir(rtl)')
  const seen=new Set<HTMLElement>()
  function refresh() {
    if(!port)return
    const bounds=port.getBoundingClientRect()
    const current={...scene,card:root.getBoundingClientRect()}
    const rows=Array.from(port.children,el=>({el,box:el.getBoundingClientRect()}))
    for(const {el,box} of rows) {
      if(!(el instanceof HTMLElement)||box.bottom<bounds.y||box.y>bounds.bottom)continue
      apply(el,current,line(box,rtl))
      seen.add(el)
    }
    for(const el of seen)if(!port.contains(el))seen.delete(el)
  }
  port.addEventListener('scroll',refresh,{passive:true})
  const changes=new MutationObserver(refresh)
  changes.observe(port,{childList:true})
  refresh()
  return ()=>{
    changes.disconnect()
    port.removeEventListener('scroll',refresh)
    seen.forEach(el=>clearInk(el))
  }
}
