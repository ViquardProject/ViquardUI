import type { Backing } from '../../packages/dom/optics.js'
import { previewSurface } from './preview-surface.js'
import { backdrop } from './scenery-swatch.js'

// A new registration marks a new revision, even when paintScene reused its
// canvas. Only app-painted planes enter the renderer. Never snapshot a DOM node.
type Plane = { source: HTMLCanvasElement }
const registered = new WeakMap<HTMLElement, Plane>()
export function registerPlane(el: HTMLElement, source?: HTMLCanvasElement) {
  if (source) registered.set(el,{source})
  else registered.delete(el)
  // Do not bubble into the panel repaint listener on the gallery.
  if (el.querySelector('.vq-adjust-thumb > canvas')) el.dispatchEvent(new Event('vq-paper-ready'))
}

// Plain surfaces still have a real pigment. Resolve only the opaque
// background colour on an approved host. Never borrow another card's art.
const plain=new WeakMap<HTMLElement,{color:string,image:HTMLCanvasElement}>()
function swatch(el:HTMLElement) {
  for (let node:HTMLElement|null=el;node;node=node.parentElement) {
    const color=getComputedStyle(node).backgroundColor
    if (color==='transparent' || color==='rgba(0, 0, 0, 0)') continue
    const cached=plain.get(el)
    if (cached?.color===color) return cached.image
    const image=document.createElement('canvas')
    image.width=image.height=1
    const ctx=image.getContext('2d')
    if (ctx) {
      ctx.fillStyle=color
      ctx.fillRect(0,0,1,1)
      plain.set(el,{color,image})
      return image
    }
  }
  return undefined
}

function planeFor(thumb: HTMLElement) {
  for (let el=thumb.parentElement;el;el=el.parentElement) {
    const plane=registered.get(el)
    if (plane) return {plane,el,source:plane.source,panel:true}
    // Never reach through a panel to the unrelated demo that launched it.
    if (el.matches('dialog,[data-vq-pane],[popover]')) return
    // The expanded player's own opaque backing masks the scrolling list.
    if (el.matches('.vq-playing,.lab-viewport')) {
      const source = el.matches('.vq-playing') ? swatch(el) : previewSurface(el,()=>swatch(el))
      return source ? {plane:source,el,source,panel:true} : undefined
    }
    if (el.matches('.lab-card,.var-settings,.var-example,.pjt-sample')) {
      const art=el.matches('.lab-card') ? backdrop(Number(el.dataset.print)||0) : undefined
      const source=art || swatch(el)
      if (source) return {plane:source,el,source,panel:!art}
      return
    }
  }
  return undefined
}

// Give the renderer one opaque, size-bounded texture per active registration.
// Alpha in the pane is the transmitted light over the material's base colour.
export function paper(): Backing {
  let last: Plane | HTMLCanvasElement | undefined, image: HTMLCanvasElement | undefined
  return thumb=>{
    if (thumb.closest('[data-private],[contenteditable]')) return
    const bar=thumb.closest<HTMLElement>('.vq-adjust-axis,.vq-adjust-segments')
    const surface=planeFor(thumb)
    if (!bar || !surface) return
    const {el,plane,source,panel}=surface
    const css=getComputedStyle(el)
    if (!image || last!==plane) {
      const next=document.createElement('canvas')
      next.width=320
      next.height=160
      const ctx=next.getContext('2d',{alpha:false})
      if (!ctx) return
      if (panel) {
        ctx.fillStyle=document.documentElement.dataset.theme==='dark'?'#292b35':'#f6f7fb'
        ctx.fillRect(0,0,320,160)
        ctx.fillStyle=css.backgroundColor
        ctx.fillRect(0,0,320,160)
      }
      ctx.drawImage(source,0,0,320,160)
      last=plane
      image=next
    }
    const area=el.getBoundingClientRect(), track=bar.getBoundingClientRect()
    const scale=panel ? 1 : 1.35
    const pos=panel ? 0 : parseFloat(css.backgroundPositionX)/100 || 0
    const x=panel ? 0 : el.clientLeft, y=panel ? 0 : el.clientTop
    const width=area.width-2*x, height=area.height-2*y
    if (width<=0 || height<=0) return
    const u=((track.left-area.left-x)/width+(scale-1)*pos)/scale
    const v=(track.top+track.height/2-area.top-y)/height
    return {image,region:{u,v,du:1/(width*scale),dv:1/height}}
  }
}
