import { bevel } from '../shared/bevel.js'
import { sampleGlass, transferTables } from '../../core/optics.js'

// A curved shoulder refracts the scene across the whole face. Keep the
// geometry separate from the pixels so a swipe only changes the sampled art.
interface Lens {
  key:string
  canvas:HTMLCanvasElement
  context:CanvasRenderingContext2D
  buffer:ImageData
  rays:Float32Array
}
// Transmission (xy), lamp, coverage, reflection (xy, weight), split (xy).
const stride=9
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
  const bend=band*1.87*ray.inward
  const split=Math.min(.22,band*1.87*ray.split)
  const outside=Math.min(15,d+ray.outward*band*(.83-.36*ray.z))
  // A small magnification in the flat area joins the curved shoulders
  // continuously, including where the normal changes at the optical axis.
  table[i]=x-u*Math.min(.18,19/w)-nx*bend
  table[i+1]=y-v*Math.min(.18,19/h)-ny*bend*(1-.74*t*t)
  table[i+2]=Math.max(0,1-Math.abs(d-1.1)*.49)*
    (.1+.61*Math.max(0,-nx*.54-ny*.84)**4+.38*Math.max(0,nx*.67+ny*.74)**5)
  table[i+3]=Math.min(1,d+.5)
  table[i+4]=x+nx*outside
  table[i+5]=y+ny*outside
  table[i+6]=ray.weight*Math.min(1,Math.max(0,-ray.z*3))
  table[i+7]=nx*split
  table[i+8]=ny*split*(1-.74*t*t)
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
  const rays=new Float32Array(sw*sh*stride)
  const r=Math.min(w/2,h/2,radius)
  for(let y=0,i=0;y<sh;y++)for(let x=0;x<sw;x++,i+=stride)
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
  const sx=src.width/art.width,sy=src.height/art.height,ox=box.x-art.x,oy=box.y-art.y
  const out=buffer.data,tables=transferTables()
  for(let i=0,j=0;i<out.length;i+=4,j+=stride) {
    if(!rays[j+3])continue
    const rx=ox+rays[j+4]!,ry=oy+rays[j+5]!
    const reflection=rays[j+6]!*Math.max(0,Math.min(1,rx,ry,art.width-rx,art.height-ry))
    sampleGlass(src,tables,out,i,(ox+rays[j]!)*sx-.5,(oy+rays[j+1]!)*sy-.5,
      fine?rays[j+7]!*sx:0,fine?rays[j+8]!*sy:0,
      rx*sx-.5,ry*sy-.5,reflection,rays[j+2]!*(dark ? .24 : 1))
    out[i+3]=255*rays[j+3]!
  }
  // Base the label colour on the reading area. Separate switching levels
  // avoid flashing when a swipe moves mid-grey artwork behind the lens.
  let sum=0,count=0
  for(let y=Math.floor(canvas.height*.3);y<canvas.height*.7;y+=3)
    for(let x=Math.floor(canvas.width*.1);x<canvas.width*.9;x+=3) {
      const i=(y*canvas.width+x)*4
      sum+=.213*out[i]!+.715*out[i+1]!+.072*out[i+2]!
      count++
    }
  const threshold=node.dataset.vqLens==='white'?140:118
  const ink=sum<count*threshold?'white':'black'
  if(node.dataset.vqLens!==ink)node.dataset.vqLens=ink
  context.putImageData(buffer,0,0)
  return 'url("'+canvas.toDataURL()+'")'
}
