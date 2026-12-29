import { artwork } from './studio-parts.js'

// The gallery, panel sampler and moving lenses all see the same crop of
// the bundled photographs. Only the wallpaper is exposed for the theme.
// There is no painted foreground, gradient or shape in this texture.
const papers: HTMLCanvasElement[] = []
const sources = new Map<string,HTMLImageElement>()
let night = false

const views = [
  ['lake', .16, .48, .34, .47],
  ['coast', .34, .04, .64, .35],
  ['lake', .04, .265, .39, .5],
  ['coast', .05, .46, .92, .53],
  ['lake', .46, .04, .42, .44]
] as const

function paper(dark: boolean, variant: number) {
  const [name,x,y,w,h]=views[variant] ?? views[0]
  const photo=sources.get(name)
  if(!photo)return
  const sheet=document.createElement('canvas')
  sheet.width=480
  sheet.height=240
  const ctx=sheet.getContext('2d')
  if(!ctx)return
  const sx=photo.naturalWidth,sy=photo.naturalHeight
  ctx.drawImage(photo,x*sx,y*sy,w*sx,h*sy,0,0,sheet.width,sheet.height)
  const img=ctx.getImageData(0,0,sheet.width,sheet.height)
  const pixels=img.data
  // Compress the photograph's dynamic range for labels outside the glass.
  // Retain the local chroma and ordering of luminance, including tiny details.
  for(let i=0;i<pixels.length;i+=4){
    const l=(.213*pixels[i]!+.715*pixels[i+1]!+.072*pixels[i+2]!)/255
    const value=dark ? 21+39*Math.sqrt(l) : 136+117*Math.sqrt(l)
    const chroma=dark ? Math.min(.28,value/165) : Math.min(.6,(255-value)/91)
    for(let j=0;j<3;j++)pixels[i+j]=value+(pixels[i+j]!-l*255)*chroma
  }
  ctx.putImageData(img,0,0)
  return sheet
}

export function backdrop(variant=0,preview=false) {
  const root=document.documentElement
  if((!preview && !root.hasAttribute('data-scenery')) || root.dataset.contrast==='true' || root.dataset.solid==='true')return
  const dark=root.dataset.theme==='dark'
  if(night!==dark){ papers.length=0;night=dark }
  const image=papers[variant] ?? paper(dark,variant)
  if(image)papers[variant]=image
  return image
}

export function scenery(signal: AbortSignal) {
  const root=document.documentElement
  const bench=document.getElementById('lab-workbench')
  const current = new Map<number, HTMLCanvasElement>()
  function update() {
    // Plain controls need no wallpaper. A separately opened preview
    // needs only its own crop, even when the gallery uses plain paper.
    const gallery=root.hasAttribute('data-scenery')
    const selected=bench && !bench.hidden && bench.dataset.paper==='soft'
      ? Number(bench.querySelector<HTMLElement>('.lab-card')?.dataset.print) : -1
    for(let i=0;i<views.length;i++) {
      const image=gallery || selected===i ? backdrop(i,true) : undefined
      if(current.get(i)===image)continue
      const token='--lab-paper-'+i
      if(image) {
        root.style.setProperty(token,'url("'+image.toDataURL()+'")')
        current.set(i,image)
      } else {
        root.style.removeProperty(token)
        current.delete(i)
        delete papers[i]
      }
    }
  }
  const view=new MutationObserver(update)
  view.observe(root,{attributeFilter:['data-scenery','data-theme','data-solid','data-contrast']})
  if(bench) {
    view.observe(bench,{attributeFilter:['hidden']})
    bench.addEventListener('vq-paper-ready',update,{signal})
  }
  signal.addEventListener('abort',()=>view.disconnect(),{once:true})
  update()
  if(sources.size)return
  const decode=async (key:string)=>{
    const photo=new Image()
    photo.src=artwork(key)
    await photo.decode()
    return [key,photo] as const
  }
  void Promise.allSettled(['lake','coast'].map(decode)).then(images=>{
    if(signal.aborted)return
    const decoded=images.flatMap(item=>item.status==='fulfilled' ? [item.value] : [])
    if(!decoded.length)return
    for(const name of ['lake','coast'])sources.set(name,decoded.find(([key])=>key===name)?.[1] ?? decoded[0]![1])
    update()
    // Invalidate the public backing planes after decode, including a
    // detail page entered directly by hash. No editor pixels are sampled.
    if(current.size && root.hasAttribute('data-scenery'))root.dataset.scenery='ready'
    else document.getElementById('lab-workbench')?.querySelector('.lab-card')?.dispatchEvent(
      new Event('vq-surface-change',{bubbles:true}))
  })
}
