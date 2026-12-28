import { bindGlassBackdrop } from '../../packages/components/basic.js'
import { approvedArt } from './surfaces-art.js'
import { previewPaper } from './preview-paper.js'
import { backdrop } from './scenery-swatch.js'

type Plane={canvas:HTMLCanvasElement,bounds:DOMRect}
type ImageCache=WeakMap<HTMLImageElement,{url:string,canvas:HTMLCanvasElement}>

// The backing plane is the cover-fitted illustration before clipping.
function picture(img:HTMLImageElement,cache:ImageCache):Plane|undefined {
  if(!img.complete || !img.naturalWidth || !approvedArt(img))return
  const rect=img.getBoundingClientRect()
  if(!rect.width || !rect.height)return
  const url=img.currentSrc || img.src, previous=cache.get(img)
  let canvas=previous?.url===url ? previous.canvas : undefined
  if(!canvas) {
    canvas=document.createElement('canvas')
    const scale=480/Math.max(img.naturalWidth,img.naturalHeight)
    canvas.width=Math.max(1,Math.round(scale*img.naturalWidth))
    canvas.height=Math.max(1,Math.round(scale*img.naturalHeight))
    const ctx=canvas.getContext('2d')
    if(!ctx)return
    ctx.drawImage(img,0,0,canvas.width,canvas.height)
    cache.set(img,{url,canvas})
  }
  const zoom=Math.max(rect.width/img.naturalWidth,rect.height/img.naturalHeight)
  const w=img.naturalWidth*zoom,h=img.naturalHeight*zoom
  const bounds=new DOMRect(rect.x+(rect.width-w)/2,rect.y+(rect.height-h)/2,w,h)
  return {canvas,bounds}
}

// Translate and clip each half of a moving postcard. Both pixels at the
// join use the same integral boundary, including RTL and last-to-first.
function splice(left:Plane,right:Plane,bounds:DOMRect,cut:number) {
  const canvas=document.createElement('canvas')
  const scale=Math.min(1,360/bounds.width,204/bounds.height)
  const w=canvas.width=Math.max(1,Math.round(bounds.width*scale))
  const h=canvas.height=Math.max(1,Math.round(bounds.height*scale))
  const ctx=canvas.getContext('2d',{willReadFrequently:true})
  if(!ctx)return
  const split=Math.round(w*cut/bounds.width)
  function paint(p:Plane,x:number,width:number) {
    if(!ctx||width<=0)return
    ctx.save()
    ctx.beginPath()
    ctx.rect(x,0,width,h)
    ctx.clip()
    ctx.scale(w/bounds.width,h/bounds.height)
    const r=p.bounds
    ctx.drawImage(p.canvas,r.x-bounds.x,r.y-bounds.y,r.width,r.height)
    ctx.restore()
  }
  paint(left,0,split)
  paint(right,split,w-split)
  return canvas
}

function postcards() {
  const cache:ImageCache=new WeakMap()
  const last=new WeakMap<Element,{left:HTMLCanvasElement,right:HTMLCanvasElement,key:string,canvas:HTMLCanvasElement}>()
  return (el:HTMLElement) => {
    const owner=el.closest('.vq-sf-postcard')
    if(!owner || owner.closest('[data-private],[data-personal],[contenteditable]'))return
    const [first,second]=owner.querySelectorAll<HTMLImageElement>(':scope > img.vq-sf-art,[data-slides] > div:not([hidden]) img.vq-sf-art')
    if(!first)return
    const a=picture(first,cache)
    if(!second || !a)return a
    const b=picture(second,cache),bounds=owner.querySelector('[data-slides]')?.getBoundingClientRect()
    if(!b||!bounds?.width||!bounds.height)return a
    const [left,right]=a.bounds.x+a.bounds.width/2<b.bounds.x+b.bounds.width/2?[a,b]:[b,a]
    const cut=right.bounds.x+right.bounds.width/2-bounds.x-bounds.width/2
    const key=[bounds.width,bounds.height,Math.round(cut)].join('/')
    const prev=last.get(owner)
    if(prev?.left===left.canvas&&prev.right===right.canvas&&prev.key===key)return {canvas:prev.canvas,bounds}
    const canvas=splice(left,right,bounds,cut)
    if(!canvas)return
    last.set(owner,{left:left.canvas,right:right.canvas,key,canvas})
    return {canvas,bounds}
  }
}

export function controlGlass(signal:AbortSignal) {
  document.addEventListener('load',e=>{
    if(e.target instanceof HTMLImageElement && e.target.closest('.vq-sf-postcard'))
      e.target.dispatchEvent(new Event('vq-surface-change',{bubbles:true}))
  },{signal,capture:true})
  bindGlassBackdrop(document.body,signal,{
    viewport:host=>host.querySelector<HTMLElement>(':scope > .lab-viewport') ?? undefined,
    background:host=>host.matches('.lab-viewport') ? previewPaper(host)?.canvas : backdrop(Number(host.dataset.print)||0),
    hasLocal:host=>!!host.querySelector('.vq-sf-postcard'),
    local:postcards()
  })
}
