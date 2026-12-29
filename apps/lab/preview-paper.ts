import { glassAllowed } from '../../packages/dom/preferences.js'
import { artwork } from './studio-parts.js'

// Only the two bundled photographs and the public gradient are eligible.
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

// Match the three gradient layers of --soft, including the CSS angle and
// elliptical radii, in a downscaled rectangle with the same aspect ratio.
function soft(ctx: CanvasRenderingContext2D, w: number, h: number) {
  const angle = 25 * Math.PI / 180
  const dx = Math.sin(angle), dy = Math.cos(angle), length = w*dx + h*dy
  const base = ctx.createLinearGradient((w-dx*length)/2,(h-dy*length)/2,(w+dx*length)/2,(h+dy*length)/2)
  base.addColorStop(0,'#9c80fc')
  base.addColorStop(1,'#f6c4d5')
  ctx.fillStyle = base
  ctx.fillRect(0,0,w,h)
  function bloom(x:number,y:number,rx:number,ry:number,ink:string,start:number,end:number) {
    ctx.setTransform(w*rx,0,0,h*ry,0,0)
    const gradient = ctx.createRadialGradient(x/rx,y/ry,0,x/rx,y/ry,1)
    gradient.addColorStop(start,ink)
    gradient.addColorStop(end,ink+'00')
    ctx.fillStyle = gradient
    ctx.fillRect(0,0,1/rx,1/ry)
  }
  bloom(.2,.2,.7,.9,'#b9eafe',.05,.9)
  bloom(.95,1.2,.85,1.1,'#fda2ab',0,.75)
}

export function previewPaper(frame: HTMLElement) {
  const name = frame.closest<HTMLElement>('#lab-workbench')?.dataset.paper
  if (!name || name === 'plain' || !glassAllowed()) return
  const photo = photos.get(name)
  if (name !== 'soft' && !photo?.naturalWidth) return
  const bounds = frame.getBoundingClientRect()
  const {width,height} = bounds
  if (!width || !height) return
  const key = [name,width,height].join('/')
  const last = planes.get(frame)
  if (last?.key === key) return {canvas:last.canvas,bounds}
  const canvas = document.createElement('canvas')
  const scale = Math.min(1,512/Math.max(width,height))
  const w = canvas.width = Math.max(1,Math.round(width*scale))
  const h = canvas.height = Math.max(1,Math.round(height*scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  if (photo) {
    const cover = Math.max(width/photo.naturalWidth,height/photo.naturalHeight)
    const sw = width/cover, sh = height/cover
    ctx.drawImage(photo,(photo.naturalWidth-sw)/2,(photo.naturalHeight-sh)/2,sw,sh,0,0,w,h)
  } else soft(ctx,w,h)
  // Read only the centre of the public background, never the live component.
  const sample = ctx.getImageData(Math.floor(w*.34),Math.floor(h*.38),
    Math.max(1,Math.floor(w*.32)),Math.max(1,Math.floor(h*.24)))
  let light = 0
  for (let i=0; i<sample.data.length; i+=4) {
    light += .213*sample.data[i]! + .715*sample.data[i+1]! + .072*sample.data[i+2]!
  }
  frame.dataset.ink = light / (sample.width*sample.height) < 127 ? 'white' : 'black'
  planes.set(frame,{key,canvas})
  return {canvas,bounds}
}

// A sheet can extend past the photograph over private editor content. Let
// broad reflected colours fade beyond the frame. Never sample that content.
const reflections = new WeakMap<HTMLCanvasElement,HTMLCanvasElement>()
function diffuse(paper: HTMLCanvasElement) {
  const cached = reflections.get(paper)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 10
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(paper,0,0,10,10)
  reflections.set(paper,canvas)
  return canvas
}

export function paintPaper(ctx: CanvasRenderingContext2D, paper: HTMLCanvasElement, x: number, y: number,
  w: number, h: number, base: string, spill: boolean) {
  const glow = spill && diffuse(paper)
  if (glow) {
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
    ctx.restore()
  }
  ctx.drawImage(paper,x,y,w,h)
}
