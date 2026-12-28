import { previewPaper } from './preview-paper.js'

type Sheet = { source:HTMLCanvasElement, key:string, canvas:HTMLCanvasElement }
const sheets = new WeakMap<HTMLElement,Sheet>()

// Downsample in CSS coordinates before resampling into the fixed optical
// texture. This also works on WebKit without CanvasRenderingContext2D.filter.
function diffuse(source:HTMLCanvasElement, frame:DOMRect, filter:string) {
  const radius = parseFloat(filter.match(/blur\(([.\d]+)px/)?.[1] ?? '0')
  const saturation = filter.match(/saturate\(([.\d]+%?)/)?.[1] ?? '1'
  const gain = parseFloat(saturation)/(saturation.endsWith('%') ? 100 : 1)
  if (!radius && gain === 1) return source
  const layer = document.createElement('canvas')
  const step = Math.max(radius*1.65,frame.width/160,frame.height/100)
  const w = layer.width = Math.max(1,Math.round(frame.width/step))
  const h = layer.height = Math.max(1,Math.round(frame.height/step))
  const ctx = layer.getContext('2d',{willReadFrequently:true})
  if (!ctx) return source
  ctx.imageSmoothingQuality = 'high'
  ctx.drawImage(source,0,0,w,h)
  if (gain !== 1) {
    const field = ctx.getImageData(0,0,w,h), p = field.data
    for (let i=0;i<p.length;i+=4) {
      const grey = p[i]!*.213+p[i+1]!*.715+p[i+2]!*.072
      for (let k=i;k<i+3;k++) p[k]=grey+(p[k]!-grey)*gain
    }
    ctx.putImageData(field,0,0)
  }
  return layer
}

// The shader supplies track, fill and lens. Only compose what is actually
// underneath that track, including the preview's frosted sheet and CSS fill.
export function previewSurface(view:HTMLElement, fallback:()=>HTMLCanvasElement|undefined) {
  const source = previewPaper(view)?.canvas ?? fallback()
  const stage = view.querySelector<HTMLElement>(':scope > .lab-stage')
  if (!source || !stage) return source
  const sheet = getComputedStyle(stage,'::before'), style = getComputedStyle(stage)
  const frame = view.getBoundingClientRect(), box = stage.getBoundingClientRect()
  if (!frame.width || !frame.height) return
  const left = box.left-frame.left, top = box.top-frame.top
  const x = parseFloat(sheet.left)||0, y = parseFloat(sheet.top)||0
  const w = box.width-x-(parseFloat(sheet.right)||0), h = box.height-y-(parseFloat(sheet.bottom)||0)
  const radius = parseFloat(sheet.borderTopLeftRadius)||0
  const filter = sheet.backdropFilter || sheet.getPropertyValue('-webkit-backdrop-filter')
  const key = [frame.width,frame.height,left,top,x,y,w,h,radius,filter,sheet.content,
    sheet.backgroundColor,style.backgroundColor,style.borderRadius].join('/')
  const cached = sheets.get(view)
  if (cached?.source===source && cached.key===key) return cached.canvas
  const canvas = document.createElement('canvas')
  canvas.width=320
  canvas.height=160
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(canvas.width/frame.width,canvas.height/frame.height)
  ctx.drawImage(source,0,0,frame.width,frame.height)
  if (sheet.content!=='none') {
    ctx.save()
    ctx.beginPath()
    ctx.roundRect(left+x,top+y,w,h,radius)
    ctx.clip()
    ctx.drawImage(diffuse(source,frame,filter),0,0,frame.width,frame.height)
    ctx.fillStyle=sheet.backgroundColor
    ctx.fillRect(0,0,frame.width,frame.height)
    ctx.restore()
  }
  ctx.beginPath()
  ctx.roundRect(left,top,box.width,box.height,parseFloat(style.borderTopLeftRadius)||0)
  ctx.fillStyle=style.backgroundColor
  ctx.fill()
  sheets.set(view,{source,key,canvas})
  return canvas
}
