import { bevel } from '../shared/bevel.js'

// A curved shoulder refracts the scene across the whole face. Keep the
// geometry separate from the pixels so a swipe only changes the sampled art.
interface Lens {
  key:string
  canvas:HTMLCanvasElement
  context:CanvasRenderingContext2D
  buffer:ImageData
  rays:Float32Array
}
const lenses=new WeakMap<HTMLElement,Lens>()
export function releaseLens(node:HTMLElement) {
  lenses.delete(node)
  node.removeAttribute('data-vq-lens')
  node.style.removeProperty('--vq-ray-image')
}

function path(w:number,h:number,r:number,x:number,y:number,table:Float32Array,i:number) {
  const u=x-w/2, v=y-h/2
  const dx=Math.abs(u)-w/2+r,dy=Math.abs(v)-h/2+r
  const a=Math.max(0,dx),b=Math.max(0,dy)
  const length=Math.sqrt(a*a+b*b)
  const d=r-length-Math.min(0,Math.max(dx,dy))
  if(d<-.5)return
  const nx=Math.sign(u)*(length?a/length:Number(dx>=dy))
  const ny=Math.sign(v)*(length?b/length:Number(dx<dy))
  const band=Math.min(25,Math.min(h,w)*.48)
  const t=Math.min(1,Math.max(0,d/band))
  const ray=bevel(t)
  // The outer lip turns the neighbouring scene back into the lens.
  // A continuous bend keeps the seam between two slides intact.
  const lip=Math.max(0,1-t*5.9)
  const bend=band*(1.87*ray.inward-1.62*lip)
  // A small magnification in the flat area joins the curved shoulders
  // continuously, including where the normal changes at the optical axis.
  table[i]=x-u*Math.min(.18,19/w)-nx*bend
  table[i+1]=y-v*Math.min(.18,19/h)-ny*bend*(1-.74*t*t)
  table[i+2]=Math.max(0,1-Math.abs(d-1.1)*.49)*
    (.1+.61*Math.max(0,-nx*.54-ny*.84)**4+.38*Math.max(0,nx*.67+ny*.74)**5)
  table[i+3]=Math.min(1,d+.5)
}

function geometry(node:HTMLElement,w:number,h:number,radius:number,scale:number) {
  const key=[w,h,radius,scale].join('/')
  const old=lenses.get(node)
  if(old?.key===key)return old
  const canvas=document.createElement('canvas')
  const sw=canvas.width=Math.max(1,Math.floor(w*scale)),sh=canvas.height=Math.max(1,Math.floor(h*scale))
  const context=canvas.getContext('2d')
  if(!context)return
  const buffer=context.createImageData(sw,sh)
  const rays=new Float32Array(buffer.data.length)
  const r=Math.min(w/2,h/2,radius)
  for(let y=0,i=0;y<sh;y++)for(let x=0;x<sw;x++,i+=4)
    path(w,h,r,(x+.5)*w/sw,(y+.5)*h/sh,rays,i)
  const lens={key,canvas,context,buffer,rays}
  lenses.set(node,lens)
  return lens
}

export function pictureLens(node:HTMLElement,box:DOMRect,radius:number,art:DOMRect,src:ImageData,dark:boolean) {
  if(src.width<2||src.height<2)return
  const fine=document.documentElement.dataset.tier==='L2'
  const scale=Math.min(fine ? 1.65 : 1.3,Math.sqrt((fine ? 42000 : 16000)/(box.width*box.height)))
  const lens=geometry(node,box.width,box.height,radius,scale)
  if(!lens)return
  const {context,canvas,buffer,rays}=lens
  const {width:w,height:h,data}=src
  const sx=w/art.width,sy=h/art.height,ox=box.x-art.x,oy=box.y-art.y
  const out=buffer.data
  for(let i=0;i<out.length;i+=4) {
    if(!rays[i+3])continue
    const x=Math.max(0,Math.min(w-1.001,(ox+rays[i]!)*sx-.5))
    const y=Math.max(0,Math.min(h-1.001,(oy+rays[i+1]!)*sy-.5))
    const ix=Math.floor(x),iy=Math.floor(y),fx=x-ix,fy=y-iy
    const p=4*(ix+iy*w),q=p+w*4
    const light=rays[i+2]!*(dark ? .38 : 1)
    for(let c=0;c<3;c++) {
      const a=data[p+c]!*(1-fx)+data[p+c+4]!*fx
      const b=data[q+c]!*(1-fx)+data[q+c+4]!*fx
      const v=a+(b-a)*fy
      out[i+c]=v+(255-v)*light
    }
    out[i+3]=255*rays[i+3]!
  }
  context.putImageData(buffer,0,0)
  return 'url("'+canvas.toDataURL()+'")'
}
