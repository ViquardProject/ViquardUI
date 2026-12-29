import { glassAllowed } from '../../packages/dom/preferences.js'
import { backdrop } from './scenery-swatch.js'
import { artwork } from './studio-parts.js'

// Only the two bundled photographs and their gallery crops are eligible.
// Neither the editor nor the contents of a component enter this texture.
const photos = new Map<string,HTMLImageElement>()
const planes = new WeakMap<HTMLElement,{key:string, canvas:HTMLCanvasElement}>()

export function refreshPaper(bench: HTMLElement) {
  bench.dispatchEvent(new Event('vq-paper-ready',{bubbles:true}))
  bench.querySelector('.lab-card')?.dispatchEvent(new Event('vq-surface-change',{bubbles:true}))
}

export function selectPaper(bench: HTMLElement, name: string) {
  bench.dataset.paper = name
  const frame = bench.querySelector<HTMLElement>('.lab-viewport')
  if (frame) {
    planes.delete(frame)
    delete frame.dataset.ink
    frame.style.removeProperty('--vq-paper-aspect')
  }
  if ((name === 'lake' || name === 'coast') && !photos.has(name)) {
    const image = new Image()
    photos.set(name,image)
    image.onload = () => {
      if (bench.isConnected && bench.dataset.paper === name) refreshPaper(bench)
    }
    image.src = artwork(name)
  }
  refreshPaper(bench)
}

// The material renderer applies the CSS crop itself. Sliders and popovers
// take the already cropped image returned by previewPaper instead.
export function controlPaper(host:HTMLElement) {
  const frame=host.matches('.lab-viewport')
  const card=frame ? host.parentElement : host
  if (frame && host.closest('#lab-workbench')?.getAttribute('data-paper')!=='soft') return previewPaper(host)?.canvas
  const print=card && backdrop(Number(card.dataset.print)||0,frame)
  if (frame && !print) return
  const ink=document.documentElement.dataset.theme==='dark' ? 'white' : 'black'
  if (print && host.dataset.ink!==ink)host.dataset.ink=ink
  if (!print)delete host.dataset.ink
  return print ?? undefined
}

export function previewPaper(frame: HTMLElement) {
  const name = frame.closest<HTMLElement>('#lab-workbench')?.dataset.paper
  if (!name || name === 'plain' || !glassAllowed()) return
  const photo = photos.get(name)
  if (name !== 'soft' && !photo?.naturalWidth) return
  const bounds = frame.getBoundingClientRect()
  const {width,height} = bounds
  if (!width || !height) return
  // Keep texture samples at display density near the lens, bounded
  // independently of the photo's native dimensions.
  const scale = Math.min(document.documentElement.dataset.tier==='L2' ? Math.min(2,devicePixelRatio) : 1,
    1024/Math.max(width,height),Math.sqrt(530000/(width*height)))
  const print = name==='soft' && backdrop(Number(frame.parentElement?.dataset.print)||0,true)
  const crop=print ? parseFloat(getComputedStyle(frame).backgroundPositionX)/100 || 0 : 0
  const key = [name,width,height,scale,crop,print && document.documentElement.dataset.theme].join('/')
  const last = planes.get(frame)
  if (last?.key === key) return {canvas:last.canvas,bounds}
  const canvas = document.createElement('canvas')
  const w = canvas.width = Math.max(1,Math.round(width*scale))
  const h = canvas.height = Math.max(1,Math.round(height*scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  // Pinned table cells use the original CSS picture, cropped as on this frame.
  if (!print && frame.querySelector('.vq-nav-table,.vq-data-scroll')) {
    frame.style.setProperty('--vq-paper-aspect',String(photo ? photo.naturalWidth/photo.naturalHeight : width/height))
  }
  if (photo) {
    const cover = Math.max(width/photo.naturalWidth,height/photo.naturalHeight)
    const sw = width/cover, sh = height/cover
    ctx.drawImage(photo,(photo.naturalWidth-sw)/2,(photo.naturalHeight-sh)/2,sw,sh,0,0,w,h)
  } else if (print) {
    const sw=print.width/1.35
    ctx.drawImage(print,(print.width-sw)*crop,0,sw,print.height,0,0,w,h)
  } else return
  // Read only the centre of the public background, never the live component.
  const sample = ctx.getImageData(Math.floor(w*.34),Math.floor(h*.38),
    Math.max(1,Math.floor(w*.32)),Math.max(1,Math.floor(h*.24)))
  let light = 0
  for (let i=0; i<sample.data.length; i+=4) {
    light += .213*sample.data[i]! + .715*sample.data[i+1]! + .072*sample.data[i+2]!
  }
  const dark=print ? document.documentElement.dataset.theme==='dark' : light/(sample.width*sample.height)<127
  frame.dataset.ink = dark ? 'white' : 'black'
  planes.set(frame,{key,canvas})
  return {canvas,bounds}
}

// A sheet can extend past the photograph over private editor content. Let
// broad reflected colours fade beyond the frame. Never sample that content.
interface Spill {glow:HTMLCanvasElement, bands:HTMLCanvasElement, depth:number}
const reflections = new WeakMap<HTMLCanvasElement,Spill>()
function diffuse(paper: HTMLCanvasElement) {
  const cached = reflections.get(paper)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 10
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(paper,0,0,10,10)
  // Match the actual boundary before transitioning to the far, soft
  // reflection. Keep just two narrow strips of the approved picture.
  const bands = document.createElement('canvas')
  const depth = Math.max(1,Math.min(48,Math.ceil(.11*paper.height)))
  bands.width = paper.width
  bands.height = 2*depth
  const b = bands.getContext('2d')
  if (!b) return
  const w = bands.width
  b.drawImage(paper,0,0,w,depth,0,0,w,depth)
  b.drawImage(paper,0,paper.height-depth,w,depth,0,depth,w,depth)
  b.globalCompositeOperation = 'destination-in'
  const taper = b.createLinearGradient(0,0,0,2*depth)
  taper.addColorStop(0,'black')
  taper.addColorStop(.5,'transparent')
  taper.addColorStop(1,'black')
  b.fillStyle = taper
  b.fillRect(0,0,bands.width,bands.height)
  const spill = {glow:canvas,bands,depth}
  reflections.set(paper,spill)
  return spill
}

export function paintPaper(ctx: CanvasRenderingContext2D, paper: HTMLCanvasElement, x: number, y: number,
  w: number, h: number, base: string, spill: boolean) {
  const field = spill && diffuse(paper)
  if (field) {
    const {glow,bands,depth} = field
    ctx.save()
    const reach = Math.min(h*1.7,520)
    // Use the same soft colour just outside the sides on narrow phones.
    ctx.drawImage(glow,x-24,y,w+48,h)
    ctx.translate(x,y)
    ctx.scale(1,-1)
    // Reflect across the top and bottom edges in screen coordinates.
    ctx.drawImage(glow,-24,0,w+48,reach)
    ctx.drawImage(glow,-24,-h-reach,w+48,reach)
    for (const [edge,far] of [[0,reach],[-h,-h-reach]] as const) {
      const fade = ctx.createLinearGradient(0,edge,0,far)
      fade.addColorStop(0,base+'30')
      fade.addColorStop(.55,base+'a0')
      fade.addColorStop(1,base)
      ctx.fillStyle = fade
      ctx.fillRect(-24,edge,w+48,far-edge)
    }
    const spread = depth*h/paper.height
    ctx.drawImage(bands,0,0,bands.width,depth,0,0,w,spread)
    ctx.drawImage(bands,0,depth,bands.width,depth,0,-h-spread,w,spread)
    ctx.restore()
  }
  ctx.drawImage(paper,x,y,w,h)
}
