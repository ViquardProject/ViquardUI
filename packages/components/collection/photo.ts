import { sampleGlass, transferTables } from '../../core/optics.js'
import { bevel, rimLight } from '../shared/bevel.js'
import { glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { requestFrame,cancelFrame } from '../../dom/scheduler.js'
import { localPixels } from '../../tokens/budget.js'

// Keep exactly the strip from which rays can reach the moving cap, in
// object-fit:cover coordinates. Cross-origin sources retain the CSS path.
const radius=19, reach=34, small=48
// L1 shares one local budget between two strips, the cap and its ImageData.
// Keep all geometry in CSS pixels even when downsampling a wide photo.
const columns=Math.floor((localPixels.highlight-2*small*small)/(4*reach))
function strip(img:HTMLImageElement,w:number,h:number,cols:number) {
  const canvas=document.createElement('canvas')
  canvas.width=cols
  canvas.height=reach*2
  const ctx=canvas.getContext('2d')
  if (!ctx || !img.naturalWidth || !img.naturalHeight) return
  const z=Math.max(w/img.naturalWidth,h/img.naturalHeight)
  const width=z*img.naturalWidth,height=z*img.naturalHeight
  ctx.scale(cols/w,1)
  ctx.drawImage(img,(w-width)/2,reach-height/2,width,height)
  try {
    const strip=ctx.getImageData(0,0,cols,reach*2)
    if(img.hasAttribute('data-muted')){
      const b=strip.data
      for(let i=0;i<b.length;i+=4)b[i]=b[i+1]=b[i+2]=b[i]!*.2126+b[i+1]!*.7152+b[i+2]!*.0722
    }
    return strip
  } catch { return }
}
function trace(target:ImageData,w:number,cut:number,before:ImageData,after:ImageData,sx:number,sy:number) {
  const {data:out,width:side}=target
  const cols=before.width, scale=cols/w
  const margin=Math.max(21,radius*sx+1), mid=Math.max(margin,Math.min(w-margin,cut))
  // The outer ray can cross the frame edge. Its clamped pixel belongs
  // to the only visible image when the divider is at either stop.
  const left=cut>0?before:after, right=cut<w?after:before
  const lut=transferTables(), fine=side>small, dark=document.documentElement.dataset.theme==='dark'
  for(let j=0;j<side;j++) for(let i=0;i<side;i++){
    const x=((i+.5)/side*2-1)*radius,y=((j+.5)/side*2-1)*radius
    const r=Math.sqrt(x*x+y*y)
    if(r>radius)continue
    const nx=x/r,ny=y/r,t=Math.min(1,(radius-r)/9)
    const ray=bevel(t)
    const d=r*.91-ray.inward*18
    const outer=r+Math.min(reach-radius,ray.returning*9)
    const u=mid+nx*d*sx, v=mid+nx*outer*sx
    const transmitted=u<cut?left:right,reflected=v<cut?left:right
    const fresnel=ray.weight*Math.min(1,Math.max(0,-ray.z*3))
    const k=4*(j*side+i)
    // Keep the whole transmitted triplet on its side of the moving seam.
    const split=fine ? Math.min(.22,18*ray.split) : 0
    sampleGlass(transmitted,lut,out,k,u*scale-.5,reach+ny*d*sy-.5,nx*split*sx*scale,ny*split*sy,
      v*scale-.5,reach+ny*outer*sy-.5,fresnel,rimLight(nx,ny,radius-r,(x/radius+1)*.5,dark),reflected)
    // A complete ray already contains its background. Avoid doubling the
    // comparison seam by putting a second translucent image on top of it.
    out[k+3]=Math.min(1,(radius-r)*2)*255
  }
}

export function photoLens(frame:HTMLElement,input:HTMLInputElement,signal:AbortSignal){
  const [after,before]=frame.querySelectorAll('img')
  const handle=frame.querySelector('i')!
  const canvas=document.createElement('canvas')
  canvas.setAttribute('aria-hidden','true')
  const ctx=canvas.getContext('2d')
  if (!ctx || !after || !before || !window.IntersectionObserver) return
  let target:ImageData|undefined,side=0
  let a:ImageData|undefined,b:ImageData|undefined,pending=0,w=0,seen=false
  let cut=input.valueAsNumber,sx=1,sy=1
  function draw(){
    pending=0
    if(signal.aborted||!a||!b)return
    if(target?.width!==side) {
      canvas.width=canvas.height=side
      target=ctx!.createImageData(side,side)
    }
    trace(target,w,cut/100*w,b,a,sx,sy)
    ctx!.putImageData(target,0,0)
    if(!canvas.isConnected)handle.prepend(canvas)
  }
  const schedule=()=>{ if(a&&b&&!pending)pending=requestFrame(draw) }
  function refresh(){
    a=b=undefined
    if (signal.aborted || !seen || !glassAllowed()) return canvas.remove()
    w=frame.clientWidth
    if(w<42 || w>4096)return canvas.remove()
    side=document.documentElement.dataset.tier==='L2'?64:small
    const cols=side===small?Math.min(w,columns):w
    a=strip(after!,w,frame.clientHeight,cols)
    b=strip(before!,w,frame.clientHeight,cols)
    if(!a||!b)return canvas.remove()
    schedule()
  }
  const io=new IntersectionObserver(entries=>{seen=!!entries[entries.length-1]?.isIntersecting;refresh()})
  const size=new ResizeObserver(refresh)
  io.observe(frame)
  size.observe(frame)
  watchPreferences(refresh,signal)
  after.addEventListener('load',refresh,{signal})
  before.addEventListener('load',refresh,{signal})
  signal.addEventListener('abort',()=>{
    cancelFrame(pending)
    io.disconnect()
    size.disconnect()
    canvas.remove()
    a=b=undefined
  },{once:true})
  return {
    move(value:number){cut=value;schedule()},
    shape(x:number,y:number){
      if(x===sx&&y===sy)return
      sx=x;sy=y
      cancelFrame(pending)
      draw()
    }
  }
}
