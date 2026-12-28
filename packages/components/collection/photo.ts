import { bevel } from '../shared/bevel.js'
import { glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { requestFrame,cancelFrame } from '../../dom/scheduler.js'

// Keep exactly the strip from which rays can reach the moving cap, in
// object-fit:cover coordinates. Cross-origin sources retain the CSS path.
const side=64, radius=19, reach=34
function strip(img:HTMLImageElement,w:number,h:number) {
  const canvas=document.createElement('canvas')
  canvas.width=w
  canvas.height=reach*2
  const ctx=canvas.getContext('2d')
  if (!ctx || !img.naturalWidth || !img.naturalHeight) return
  const z=Math.max(w/img.naturalWidth,h/img.naturalHeight)
  const width=z*img.naturalWidth,height=z*img.naturalHeight
  ctx.drawImage(img,(w-width)/2,reach-height/2,width,height)
  try { return ctx.getImageData(0,0,w,reach*2).data }
  catch { return }
}
type Pixels=Uint8ClampedArray
function trace(out:Pixels,w:number,cut:number,before:Pixels,after:Pixels,sx:number,sy:number) {
  const margin=Math.max(21,radius*sx+1), mid=Math.max(margin,Math.min(w-margin,cut))
  function index(x:number,y:number) {
    return 4*(Math.max(0,Math.min(w-1,Math.floor(x)))+w*Math.max(0,Math.min(2*reach-1,Math.floor(reach+y))))
  }
  for(let j=0;j<side;j++) for(let i=0;i<side;i++){
    const x=((i+.5)/side*2-1)*radius,y=((j+.5)/side*2-1)*radius
    const r=Math.sqrt(x*x+y*y)
    if(r>radius)continue
    const nx=x/r,ny=y/r,t=Math.min(1,(radius-r)/9)
    const ray=bevel(t)
    const d=r*.91-ray.inward*18
    const outer=r+ray.outward*9
    const u=mid+nx*d*sx, v=mid+nx*outer*sx
    const a=index(u,ny*d*sy), b=index(v,ny*outer*sy)
    const transmitted=u<cut?before:after,reflected=v<cut?before:after
    const fresnel=ray.weight*Math.min(1,Math.max(0,-ray.z*3))
    const k=4*(j*side+i)
    for(let c=0;c<3;c++) {
      const f=transmitted[a+c]!,g=reflected[b+c]!
      out[k+c]=Math.sqrt(f*f+(g*g-f*f)*fresnel)
    }
    out[k+3]=Math.min(1,(radius-r)*2)*(185-132*t)
  }
}

export function photoLens(frame:HTMLElement,input:HTMLInputElement,signal:AbortSignal){
  const [after,before]=frame.querySelectorAll('img')
  const handle=frame.querySelector('i')!
  const canvas=document.createElement('canvas')
  canvas.width=canvas.height=side
  canvas.setAttribute('aria-hidden','true')
  const ctx=canvas.getContext('2d')
  if (!ctx || !after || !before || !window.IntersectionObserver) return
  const target=ctx.createImageData(side,side)
  let a:Pixels|undefined,b:Pixels|undefined,pending=0,w=0,seen=false
  let cut=input.valueAsNumber,sx=1,sy=1
  function draw(){
    pending=0
    if(signal.aborted||!a||!b)return
    trace(target.data,w,cut/100*w,b,a,sx,sy)
    ctx!.putImageData(target,0,0)
    if(!canvas.isConnected)handle.prepend(canvas)
  }
  const schedule=()=>{ if(a&&b&&!pending)pending=requestFrame(draw) }
  function refresh(){
    a=b=undefined
    canvas.remove()
    if (signal.aborted || !seen || document.documentElement.dataset.tier!=='L2' || !glassAllowed()) return
    w=frame.clientWidth
    if(w<42 || w>4096)return
    a=strip(after!,w,frame.clientHeight)
    b=strip(before!,w,frame.clientHeight)
    if(b&&before!.hasAttribute('data-muted')){
      for(let i=0;i<b.length;i+=4)b[i]=b[i+1]=b[i+2]=b[i]!*.2126+b[i+1]!*.7152+b[i+2]!*.0722
    }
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
