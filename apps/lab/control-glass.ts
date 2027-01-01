import { previewBudget } from './preview-budget.js'
import { bindGlassBackdrop, type GlassPlane } from '../../packages/components/basic.js'
import { approvedArt } from './surfaces-art.js'
import { backdropTone } from './backdrop-tone.js'
import { controlPaper } from './preview-paper.js'

type ImageCache=WeakMap<HTMLImageElement,{url:string,canvas:HTMLCanvasElement}>

// The backing plane is the cover-fitted illustration before clipping.
function picture(img:HTMLImageElement,cache:ImageCache):GlassPlane|undefined {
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

function postcards() {
  const cache:ImageCache=new WeakMap()
  return (el:HTMLElement):GlassPlane|undefined => {
    const owner=el.closest('.vq-sf-postcard')
    if(!owner || owner.closest('[data-private],[data-personal],[contenteditable]'))return
    const [first,second]=owner.querySelectorAll<HTMLImageElement>(':scope > img.vq-sf-art,[data-slides] > div:not([hidden]) img.vq-sf-art')
    if(!first)return
    const a=picture(first,cache)
    if(!second || !a)return a
    const b=picture(second,cache)
    if(!b)return a
    // A wrap or RTL move can put the later DOM child on the left.
    // Use the clipping edge of the slide, not its cover-fitted artwork.
    const firstBox=first.parentElement!.getBoundingClientRect()
    const secondBox=second.parentElement!.getBoundingClientRect()
    const [left,right]=firstBox.left<secondBox.left ? [a,b] : [b,a]
    return {...left,neighbor:{...right,start:Math.max(firstBox.left,secondBox.left)}}
  }
}

export function controlGlass(signal:AbortSignal) {
  backdropTone(signal)
  previewBudget(signal)
  document.addEventListener('load',e=>{
    if(e.target instanceof HTMLImageElement && e.target.closest('.vq-sf-postcard'))
      e.target.dispatchEvent(new Event('vq-surface-change',{bubbles:true}))
  },{signal,capture:true})
  bindGlassBackdrop(document.body,signal,{
    viewport:host=>host.querySelector<HTMLElement>(':scope > .lab-viewport') ?? undefined,
    background:controlPaper,
    readable:host=>host.hasAttribute('data-ink'),
    hasLocal:host=>!!host.querySelector('.vq-sf-postcard'),
    local:postcards()
  })
}
