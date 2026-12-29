import { sampleGlass, transferTables } from '../../core/optics.js'
import { compactDock, compactTab, dock, tab } from '../../tokens/geometry.js'
import { limitDetail } from '../../dom/pressure.js'
import { glassAllowed } from '../../dom/preferences.js'
import { backdropLens, facet } from '../shared/facet.js'
import { registeredScene, type GlassScene } from '../shared/scene.js'

export interface LensFrame {
  lift:number
  stretch:number
  offset:number // signed slot distance from the rail centre
  gleam:number
}

interface Plane {
  source:ImageData
  sx:number
  sy:number
  cx:number
  cy:number
  railWidth:number
  railHeight:number
  cap:number
  dark:boolean
  fine:boolean
}

function locate(bar:HTMLElement, segment:boolean, {source,card,zoom,crop}:GlassScene):Plane {
  const rect=bar.getBoundingClientRect()
  const sx=source.width/(card.width*zoom), sy=source.height/card.height
  return {
    source,sx,sy,
    cx:rect.left+.5*rect.width-card.left+card.width*(zoom-1)*crop,
    cy:rect.top+.5*rect.height-card.top,
    railWidth:rect.width,railHeight:rect.height-(segment?10:0),
    cap:segment ? Math.max(15,.9375*parseFloat(getComputedStyle(document.documentElement).fontSize)) : 27,
    dark:document.documentElement.dataset.theme==='dark',
    fine:document.documentElement.dataset.tier==='L2' && !limitDetail()
  }
}

// A highlight on the fixed rail is transmitted through the travelling
// lens. Evaluate one neutral light profile at the same three ray hits as
// the artwork. The surface highlight below does not split wavelengths.
function railLight(plane:Plane, x:number, y:number, dx:number, dy:number,
  pixels:Uint8ClampedArray, i:number, reflected:number) {
  const half=plane.railHeight*.5
  const end=Math.abs(x)-plane.railWidth*.5+half
  if(end < -1 && Math.abs(Math.abs(y)-half)>2)return
  const {linear,encoded}=transferTables()
  const power=(y<0 ? .45 : .23)*(plane.dark ? .58 : 1)*(1-reflected)
  for(let c=0;c<3;c++) {
    const u=Math.max(0,Math.abs(x+(1-c)*dx)-plane.railWidth*.5+half)
    const v=y+(1-c)*dy
    const distance=half-Math.sqrt(u*u+v*v)
    const intensity=Math.max(0,1-Math.abs(distance-.65)*1.08)*power
    if(!intensity)continue
    const l=linear[pixels[i+c]!]!
    pixels[i+c]=encoded[Math.round(4096*(l+(1-l)*intensity))]!
  }
}

function glint(dark:boolean, nx:number, ny:number, d:number, gleam:number) {
  const side=nx*(-.52+gleam)-ny*.84
  const primary=Math.max(0,side), fill=Math.max(0,-side)
  const lamp=Math.min(.8,.06+.72*primary**6+.48*fill**6)
  const lip=Math.max(0,1-Math.abs(d-.7)*1.12)
  const trough=Math.max(0,1-Math.abs(d-2.05)*.82)
  return lamp*lip*(dark ? .52 : 1)-.14*trough
}

export function traceLens(image:ImageData, plane:Plane, w:number, h:number, offset:number, scaleY:number, frame:LensFrame) {
  const {source,sx,sy,cx,cy,fine}=plane
  const {lift,gleam}=frame
  const {width,height,data}=image
  const lut=transferTables()
  const radius=Math.min(plane.cap*scaleY,h/2,w/2)
  const band=Math.min(12,h*.24,w*.24)
  const amount=lift*(2-lift)
  const split=fine?amount:0
  data.fill(0)
  for(let row=0;row<height;row++){
    const y=(row+.5)*h/height
    const skip=Math.min(y,h-y)>band ? Math.ceil(Math.max(radius,band)*width/w) : width
    for(let col=0;col<width;col++){
      if(col===skip && col<width-skip)col=width-skip
      const x=(col+.5)*w/width
      const ray=facet(w,h,radius,x,y,lift)
      if(!ray)continue
      const {nx,ny,bend,reflection,outside,mask,d}=ray
      const px=offset+x-w/2, py=y-h/2
      const u=px-nx*bend*amount, v=py-ny*bend*amount
      const tx=(cx+u)*sx-.5, ty=(cy+v)*sy-.5
      if(tx<0 || ty<0 || tx>=source.width || ty>=source.height)continue
      const rx=(cx+px+nx*outside)*sx-.5, ry=(cy+py+ny*outside)*sy-.5
      const visible=Math.max(0,Math.min(1,rx,ry,source.width-1-rx,source.height-1-ry))
      const delta=ray.split*split, i=4*(row*width+col)
      sampleGlass(source,lut,data,i,tx,ty,nx*delta*sx,ny*delta*sy,rx,ry,reflection*visible,
        glint(plane.dark,nx,ny,d,gleam))
      railLight(plane,u,v,nx*delta,ny*delta,data,i,reflection*visible)
      // Replace the original track rather than drawing a second line on top.
      // The whole flat interior remains zero-alpha, including dark mode.
      data[i+3]=255*Math.min(1,mask*1.74)*Math.min(1,d+.58)
    }
  }
}

// Cap the allocation after rounding too. Enlarged text can raise a
// capsule past the limit for the separate SVG displacement map.
function size(canvas:HTMLCanvasElement,width:number,height:number,fine:boolean) {
  const density=Math.min(fine ? 1.65 : 1.1,devicePixelRatio,Math.sqrt(32000/(width*height*2.2)))
  canvas.width=Math.max(1,Math.min(32000,Math.ceil(width*1.46*density)))
  canvas.height=Math.max(1,Math.min(Math.floor(32000/canvas.width),Math.ceil(height*1.48*density)))
}

// The small SVG field has a narrower size range than a registered photo.
export function fitsLensField(width:number, height:number) {
  return width>=42 && width<=165 && height>=24 && height<=64
}

// One scratch buffer per active drag, capped independently of display DPR.
// The two sources (artwork and vector ink) share the same CSS transform.
// Cache their relative origins; document scrolling moves them together.
export function sceneLens(bar:HTMLElement, shell:HTMLElement, segment:boolean, width:number, height:number) {
  const hosted=!!bar.closest('.vq-glass-host')
  const field=fitsLensField(width,height)
  if(!hosted && !field)return
  const canvas=document.createElement('canvas')
  canvas.className='vq-nav-scene'
  const ctx=canvas.getContext('2d')
  if(!ctx)return
  const wide=!!bar.closest('[data-vq-navigation=wide]')
  const model=segment ? wide?tab:compactTab : wide?dock:compactDock
  let plane:Plane|undefined, buffer:ImageData|undefined, latest:LensFrame|undefined
  let release:ReturnType<typeof backdropLens>, waiting:MutationObserver|undefined
  function attach() {
    const scene=registeredScene(bar)
    if(!scene || scene.card.width<=0 || scene.card.height<=0)return
    plane=locate(bar,segment,scene)
    release?.()
    waiting?.disconnect()
    release=waiting=undefined
    size(canvas,width,height,plane.fine)
    buffer=ctx!.createImageData(canvas.width,canvas.height)
  }
  attach()
  shell.prepend(canvas)
  if(!plane) {
    size(canvas,width,height,false)
    if(field)release=backdropLens(canvas,new DOMRect(0,0,width,height),'dock')
    if(!hosted && !release) {
      canvas.remove()
      return
    }
    // A photo may decode after the spring has stopped at full lift.
    // Refresh once on registration even when the finger is motionless.
    if(hosted) {
      waiting=new MutationObserver(()=>{
        if(latest && glassAllowed())draw(latest)
      })
      waiting.observe(bar,{attributeFilter:['data-vq-tone','data-vq-lens']})
    }
  }
  function draw(frame:LensFrame) {
    if(waiting) { latest=frame;attach() }
    if(!plane || !buffer)return
    const {lift,stretch,offset}=frame
    const w=width*(model.width+lift*model.growth+stretch*model.stretch)
    const h=height*(1+lift*model.rise-stretch*model.squeeze)
    traceLens(buffer,plane,w,h,width*offset*(1+model.spread*lift),h/height,frame)
    ctx!.putImageData(buffer,0,0)
  }
  return {draw,close(){ waiting?.disconnect();release?.();canvas.remove();canvas.width=canvas.height=0 }}
}
