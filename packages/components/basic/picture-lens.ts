import { sampleGlass, transferTables } from '../../core/optics.js'
import { bevel, rimLight } from '../shared/bevel.js'

// A curved shoulder refracts the scene across the whole face. Keep the
// geometry separate from the pixels so a swipe only changes the sampled art.
interface Aperture {focus:Float32Array,sums:Float32Array}
interface Lens {
  key:string
  canvas:HTMLCanvasElement
  context:CanvasRenderingContext2D
  buffer:ImageData
  rays:Float32Array
  reel:Aperture|undefined
}
const stride = 9
const lenses=new WeakMap<HTMLElement,Lens>()
export function releaseLens(node:HTMLElement) {
  lenses.delete(node)
  node.removeAttribute('data-vq-lens')
  node.style.removeProperty('--vq-ray-image')
  node.style.removeProperty('--vq-left-ink')
  node.style.removeProperty('--vq-right-ink')
}

function path(w:number,h:number,r:number,x:number,y:number,table:Float32Array,i:number,focus?:Float32Array) {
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
  // The near and far samples follow separate paths. Folding the
  // transmission outwards at the lip makes the slide seam jump twice.
  const bend=band*1.87*ray.inward
  const split=Math.min(.22,band*1.87*ray.split)
  const outside=Math.min(21,d+ray.returning*band)
  // A small magnification in the flat area joins the curved shoulders
  // continuously, including where the normal changes at the optical axis.
  table[i]=x-u*Math.min(.18,19/w)-nx*bend
  table[i+1]=y-v*Math.min(.18,19/h)-ny*bend*(1-.74*t*t)
  table[i+2]=rimLight(nx,ny,d,x/w,false)
  table[i+3]=Math.min(1,d+.5)
  table[i+4]=x+nx*outside
  table[i+5]=y+ny*outside
  table[i+6]=ray.weight*Math.min(1,Math.max(0,-ray.z*3))
  table[i+7]=nx*split
  table[i+8]=ny*split*(1-.74*t*t)
  // The steep lip stays in focus. The flat reading area gathers light
  // from a wider part of the image, even when the reel is stationary.
  if(focus) {
    const f=Math.max(0,Math.min(1,(t-.065-.17*nx*nx)/.54))
    focus[i/stride]=f*f*(3-2*f)
  }
}

function geometry(node:HTMLElement,w:number,h:number,radius:number,fine:boolean) {
  // The carousel's diffuse interior needs fewer texels. Keep its sampling
  // grid identical at rest, in motion and on the frame where the reel lands.
  const moving=node.matches('[data-slides] + [data-glass=panel]')
  const density=moving ? (fine ? 1.25 : 1) : (fine ? 1.65 : 1.3)
  const budget=moving ? (fine ? 22000 : 14000) : (fine ? 42000 : 16000)
  const scale=Math.min(density,Math.sqrt(budget/(w*h)))
  const key=[w,h,radius,scale,moving].join('/')
  const old=lenses.get(node)
  if(old?.key===key)return old
  const canvas=document.createElement('canvas')
  const sw=canvas.width=Math.max(1,Math.floor(w*scale)),sh=canvas.height=Math.max(1,Math.floor(h*scale))
  const context=canvas.getContext('2d')
  if(!context)return
  const buffer=context.createImageData(sw,sh)
  const rays=new Float32Array(sw*sh*stride)
  const reel=moving ? {
    focus:new Float32Array(sw*sh), sums:new Float32Array((sw+1)*(sh+1)*3)
  } : undefined
  const r=Math.min(w/2,h/2,radius)
  for(let y=0,i=0;y<sh;y++)for(let x=0;x<sw;x++,i+=stride)
    path(w,h,r,(x+.5)*w/sw,(y+.5)*h/sh,rays,i,reel?.focus)
  const lens:Lens={key,canvas,context,buffer,rays,reel}
  lenses.set(node,lens)
  return lens
}

interface Neighbor {src:ImageData,art:DOMRect,start:number}

function map(box:DOMRect,art:DOMRect,src:ImageData) {
  return {src,art,sx:src.width/art.width,sy:src.height/art.height,ox:box.x-art.x,oy:box.y-art.y}
}

// A summed-area table gives every aperture a constant cost. Integrate
// linear light from the actual projected pixels, never the overlaid label.
// The bounds exclude the transparent corners and the specular rim.
function diffuse(buffer:ImageData,{sums,focus}:Aperture) {
  const {width:w,height:h,data}=buffer
  const {linear,encoded}=transferTables()
  const pitch=(w+1)*3
  for(let y=0,i=0;y<h;y++) {
    let r=0,g=0,b=0
    for(let x=0,k=(y+1)*pitch+3;x<w;x++,k+=3,i+=4) {
      sums[k]=sums[k-pitch]!+(r+=linear[data[i]!]!)
      sums[k+1]=sums[k+1-pitch]!+(g+=linear[data[i+1]!]!)
      sums[k+2]=sums[k+2-pitch]!+(b+=linear[data[i+2]!]!)
    }
  }
  const inset=Math.ceil(h*.18)
  const spread=Math.min(w*.31,h*2.1)
  for(let y=0,i=0;y<h;y++) {
    const top=pitch*Math.max(inset,y-inset),bottom=pitch*Math.min(h-inset,y+inset+1)
    for(let x=0;x<w;x++,i+=4) {
      const f=focus[i/4]!
      if(!f)continue
      const radius=Math.round(Math.sqrt(f)*spread),weight=Math.min(1,f*2.3)
      const a=Math.max(inset,x-radius)*3,b=Math.min(w-inset,x+radius+1)*3
      const area=(bottom-top)/pitch*(b-a)/3
      if(area<=0)continue
      for(let c=0;c<3;c++) {
        const sum=sums[bottom+b+c]!-sums[top+b+c]!-sums[bottom+a+c]!+sums[top+a+c]!
        const v=linear[data[i+c]!]!
        data[i+c]=encoded[Math.round(4096*Math.max(0,Math.min(1,v+weight*(sum/area-v))))]!
      }
    }
  }
}

// The two arrows can sit over different slides. Measure each patch of
// projected light independently without re-reading layout during a drag.
function ink(node:HTMLElement,{width:w,height:h,data}:ImageData,reel:boolean) {
  function tone(from:number,to:number,white:boolean) {
    let total=0,count=0
    for(let y=Math.floor(h*.3);y<h*.7;y+=3) {
      for(let x=Math.floor(from);x<to;x+=3) {
        const k=(y*w+x)*4
        total+=.213*data[k]!+.715*data[k+1]!+.072*data[k+2]!
        count++
      }
    }
    // Hysteresis prevents flicker when a seam pauses under a label.
    const threshold=white ? (reel ? 123 : 140) : 118
    return total<count*threshold ? 'white' : 'black'
  }
  const inset=reel ? .38 : .1
  const label=tone(w*inset,w*(1-inset),node.dataset.vqLens==='white')
  if(node.dataset.vqLens!==label)node.dataset.vqLens=label
  if(!reel)return
  for(const side of ['left','right']) {
    const key='--vq-'+side+'-ink', prior=node.style.getPropertyValue(key)
    const size=Math.min(h,w/2)
    const x=side==='left' ? size/2 : w-size/2
    const color=tone(x-size*.18,x+size*.18,prior==='white')
    if(prior!==color)node.style.setProperty(key,color)
  }
}

export function pictureLens(node:HTMLElement,box:DOMRect,radius:number,art:DOMRect,src:ImageData,dark:boolean,next?:Neighbor) {
  if(src.width<2||src.height<2)return
  const fine=document.documentElement.dataset.tier==='L2'
  const lens=geometry(node,box.width,box.height,radius,fine)
  if(!lens)return
  const {context,canvas,buffer,rays}=lens
  const left=map(box,art,src), right=next && map(box,next.art,next.src)
  const start=next?.start ?? Infinity
  const out=buffer.data, lut=transferTables()
  for(let i=0,j=0;i<out.length;i+=4,j+=stride) {
    if(!rays[j+3])continue
    const tx=rays[j]!, mirror=rays[j+4]!
    const p=right && tx>=start ? right : left
    const q=right && mirror>=start ? right : left
    const rx=q.ox+mirror,ry=q.oy+rays[j+5]!
    const f=rays[j+6]!*Math.max(0,Math.min(1,rx,ry,q.art.width-rx,q.art.height-ry))
    sampleGlass(p.src,lut,out,i,(p.ox+tx)*p.sx-.5,(p.oy+rays[j+1]!)*p.sy-.5,
      fine ? rays[j+7]!*p.sx : 0,fine ? rays[j+8]!*p.sy : 0,
      rx*q.sx-.5,ry*q.sy-.5,f,rays[j+2]!*(dark ? .24 : 1),q.src)
    out[i+3]=255*rays[j+3]!
  }
  if(lens.reel)diffuse(buffer,lens.reel)
  ink(node,buffer,!!lens.reel)
  context.putImageData(buffer,0,0)
  return 'url("'+canvas.toDataURL()+'")'
}
