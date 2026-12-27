import { facet } from '../../packages/components/basic.js'
import { cancelFrame,requestFrame } from '../../packages/dom/scheduler.js'

function daylight(p:CanvasRenderingContext2D) {
  p.fillStyle='#fafafb'
  p.fillRect(0,0,256,768)
  function pool(x:number,y:number,r:number,ink:string) {
    const g=p.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,ink)
    g.addColorStop(1,ink+'00')
    p.fillStyle=g
    p.fillRect(0,0,256,768)
  }
  pool(30,148,310,'#acd7ff')
  pool(84,369,289,'#b3abff')
  pool(42,660,251,'#85d9fd')
  pool(90,550,150,'#ffd4e3')
  p.fillStyle='#ffffff7d'
  p.beginPath()
  p.moveTo(-15,481)
  p.bezierCurveTo(42,490,249,332,248,203)
  p.bezierCurveTo(272,366,152,551,-15,605)
  p.fill()
}

function sky(dark:boolean) {
  const surface=document.createElement('canvas')
  surface.width=256
  surface.height=768
  const p=surface.getContext('2d')
  if (!p) return
  if (dark) {
    const tint=p.createLinearGradient(0,0,0,768)
    tint.addColorStop(0,'#232936')
    tint.addColorStop(.56,'#292a36')
    tint.addColorStop(1,'#212631')
    p.fillStyle=tint
    p.fillRect(0,0,256,768)
  } else daylight(p)
  const fade=p.createLinearGradient(209,0,256,0)
  fade.addColorStop(0,'white')
  fade.addColorStop(1,'transparent')
  p.globalCompositeOperation='destination-in'
  p.fillStyle=fade
  p.fillRect(0,0,256,768)
  return {pixels:p.getImageData(0,0,256,768).data,art:'url("'+surface.toDataURL()+'")'}
}

// Reflect adjacent colours and bend the transmitted ray along the rounded
// inset. The static backing means only a resize or a theme change needs work.
function edges(side:HTMLElement,panel:HTMLElement,pixels:Uint8ClampedArray) {
  const w=panel.clientWidth,h=panel.clientHeight
  const s=Math.min(1.25,Math.sqrt(190000/(w*h)))
  const layer=document.createElement('canvas')
  layer.width=Math.ceil(w*s)
  layer.height=Math.ceil(h*s)
  const ctx=layer.getContext('2d')
  if (!ctx) return 'none'
  const img=ctx.createImageData(layer.width,layer.height)
  const sx=256/side.clientWidth, sy=768/side.clientHeight
  const left=panel.offsetLeft,top=panel.offsetTop
  const sample=(x:number,y:number)=>4*(Math.min(255,Math.max(0,Math.floor((x+left)*sx)))+
    256*Math.min(767,Math.max(0,Math.floor((y+top)*sy))))
  for (let j=0;j<layer.height;j++) {
    const y=(j+.5)*h/layer.height
    for (let i=0;i<layer.width;i++) {
      const x=(i+.5)*w/layer.width
      if (x>14 && x<w-14 && y>26 && y<h-26) { i=Math.floor((w-14)*layer.width/w); continue }
      const ray=facet(w,h,26,x,y)
      if (!ray) continue
      const {nx,ny,bend,outside,mask,reflection}=ray
      const a=sample(x-nx*bend,y-ny*bend)
      const b=sample(x+nx*outside,y+ny*outside)
      const k=4*(j*layer.width+i)
      for(let c=0;c<3;c++) {
        const t=pixels[a+c]!,e=pixels[b+c]!
        img.data[k+c]=Math.sqrt(t*t+(e*e-t*t)*reflection)
      }
      img.data[k+3]=mask*155*pixels[a+3]!/255
    }
  }
  ctx.putImageData(img,0,0)
  return 'url("'+layer.toDataURL()+'")'
}

export function chrome(signal:AbortSignal) {
  const root=document.documentElement
  const side=document.getElementById('lab-sidebar')!
  const panel=side.querySelector<HTMLElement>('.lab-side-panel')!
  let pending=0, shine=0, pointer=0
  function render() {
    pending=0
    const active=innerWidth>900 && root.dataset.tier!=='L0' && root.hasAttribute('data-scenery') &&
      root.dataset.solid!=='true' && root.dataset.contrast!=='true' && !!panel.clientWidth && !!panel.clientHeight
    const dark=root.dataset.theme==='dark'
    if(dark || !active) {
      cancelFrame(shine)
      shine=0
      panel.style.removeProperty('--shore')
    }
    const source=active && sky(dark)
    root.toggleAttribute('data-shell-art',!!source)
    if (!source) {
      side.style.removeProperty('--rail-art')
      panel.style.removeProperty('--rail-reflection')
      return
    }
    side.style.setProperty('--rail-art',source.art)
    panel.style.setProperty('--rail-reflection',root.dataset.tier==='L2' ? edges(side,panel,source.pixels):'none')
  }
  const schedule=()=>{if(!pending) pending=requestFrame(render)}
  const size=new ResizeObserver(schedule)
  size.observe(panel)
  const change=new MutationObserver(events=>{
    if (events.some(e=>e.attributeName==='data-theme')) {
      side.style.removeProperty('--rail-art')
      panel.style.removeProperty('--rail-reflection')
    }
    schedule()
  })
  change.observe(root,{attributeFilter:['data-tier','data-scenery','data-solid','data-contrast','data-theme']})
  side.addEventListener('pointermove',e=>{
    if(root.dataset.theme==='dark' || !root.hasAttribute('data-shell-art') || root.dataset.tier!=='L2') return
    pointer=e.clientY
    if(!shine) shine=requestFrame(()=>{
      shine=0
      panel.style.setProperty('--shore',(pointer/innerHeight*100).toFixed(1)+'%')
    })
  },{signal,passive:true})
  signal.addEventListener('abort',()=>{
    size.disconnect()
    change.disconnect()
    cancelFrame(pending)
    cancelFrame(shine)
  },{once:true})
  schedule()
}
