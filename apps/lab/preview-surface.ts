import { previewPaper } from './preview-paper.js'

type Sheet = { source:HTMLCanvasElement, key:string, canvas:HTMLCanvasElement }
const sheets = new WeakMap<HTMLElement,Sheet>()

// A transparent stage should sample the public background directly.
// Only paint a second layer when the component really has a backing.
export function previewSurface(view:HTMLElement, fallback:()=>HTMLCanvasElement|undefined) {
  const source = previewPaper(view)?.canvas ?? fallback()
  const stage = view.querySelector<HTMLElement>(':scope > .lab-preview-scroll > .lab-stage')
  if (!source || !stage) return source
  const style = getComputedStyle(stage)
  if (style.backgroundColor === 'rgba(0, 0, 0, 0)') return source
  const frame = view.getBoundingClientRect(), box = stage.getBoundingClientRect()
  if (!frame.width || !frame.height) return
  const left = box.left-frame.left, top = box.top-frame.top
  const key = [frame.width,frame.height,left,top,box.width,box.height,style.backgroundColor,style.borderRadius].join('/')
  const cached = sheets.get(view)
  if (cached?.source===source && cached.key===key) return cached.canvas
  const canvas = document.createElement('canvas')
  canvas.width=320
  canvas.height=160
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(canvas.width/frame.width,canvas.height/frame.height)
  ctx.drawImage(source,0,0,frame.width,frame.height)
  ctx.beginPath()
  ctx.roundRect(left,top,box.width,box.height,parseFloat(style.borderTopLeftRadius)||0)
  ctx.fillStyle=style.backgroundColor
  ctx.fill()
  sheets.set(view,{source,key,canvas})
  return canvas
}
