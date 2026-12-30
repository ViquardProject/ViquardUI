import { clamp } from '../../core/adjust.js'
import type { RailState } from '../../core/optics.js'

type Cap = Pick<RailState,'lift'|'scaleX'|'scaleY'|'value'|'fill'>

// Low-power projection of the track's own thin, neutral highlight.
// Same cap and incidence as selectorGlass. Leave the background to the
// compositor and the lettering to the separate glyph plane.
function smooth(x: number) {
  const t = clamp(x)
  return t*t*(3-2*t)
}

function trace(h: number, sin: number, cos: number, index: number) {
  const c = Math.sqrt(index*index-sin*sin)
  return h*sin*(c-cos)/(cos*c+sin*sin)
}

function seam(image: ImageData, thumb: Cap, radius: number, length: number) {
  const { width, height, data } = image
  const { scaleX, scaleY, fill, value } = thumb
  const r = radius*scaleY, end = Math.max(0, fill/2-radius), axis = scaleY/scaleX
  const rail = radius+2, left = rail-value, right = length-rail-value
  function sample(x: number, y: number) {
    const dx = x-clamp(x,left,right)
    return 1-smooth((Math.abs(rail-Math.sqrt(dx*dx+y*y)-.38)-.05)/1.23)
  }
  data.fill(0)
  // Mirror the two long edges and skip the centre, where all rays agree.
  for (let j=0; j<height/2; j++) {
    const y = r*(1-(2*j+1)/height)
    if (y < rail-2 && value-fill*scaleX/2 >= rail && value+fill*scaleX/2 <= length-rail) break
    for (let i=0; i<width; i++) {
      const x = ((i+.5)/width-.5)*fill
      const dx = (x-clamp(x,-end,end))*scaleY
      const d = Math.sqrt(dx*dx+y*y)
      if (d>r || d<.6*r) continue
      const u = 1-(r-d)/(.53*r)
      const inv = 1/Math.sqrt(dx*dx*axis*axis+y*y)
      const nx = dx*axis*inv, ny = y*inv
      const slope = 1.26*u*u/Math.sqrt(1-.92*u*u)
      const cos = 1/Math.sqrt(1+slope*slope), sin = slope*cos
      const h = r*(.61-.44*u*u)*clamp(thumb.lift)
      const bend = trace(h,sin,cos,1.49)
      const q = bend*(.06+.94*smooth((ny-.81)/.19))
      const spread = 1+(1.5+17*Math.abs(nx*ny))*sin*sin
      const red = q+spread*(trace(h,sin,cos,1.469)-bend)
      const blue = q+spread*(trace(h,sin,cos,1.516)-bend)
      const a = sample(x*scaleX-nx*red,y-ny*red)
      const b = sample(x*scaleX-nx*q,y-ny*q)
      const c = sample(x*scaleX-nx*blue,y-ny*blue)
      const alpha = Math.max(a,b,c)
      if (!alpha) continue
      const k = 4*(j*width+i)
      data[k] = 255*a/alpha
      data[k+1] = 255*b/alpha
      data[k+2] = 255*c/alpha
      data[k+3] = 77*alpha
    }
    const row = 4*width
    data.copyWithin((height-1-j)*row,j*row,(j+1)*row)
  }
}

export function segmentProjection(thumb: HTMLElement, length: number, width: number, height: number) {
  const radius = height/2
  if (!length || !radius || !width) return
  const canvas = document.createElement('canvas')
  let last = ''
  const w = canvas.width = Math.min(320,Math.ceil(width*2.7))
  const h = canvas.height = Math.min(128,Math.ceil(radius*3)*2)
  const context = canvas.getContext('2d')
  if (!context || !w) return
  const image = context.createImageData(w,h)
  canvas.className = 'vq-segment-seam'
  thumb.prepend(canvas)
  return {
    canvas,
    draw(t: Cap) {
      // Identical slots share the same light until a rounded rail end
      // comes into the projected footprint. No frame loop on a still press.
      const edge = Math.min(t.value,length-t.value) < t.fill*t.scaleX/2+radius+3
      const key = [edge ? t.value : 0,t.fill,t.scaleX,t.scaleY,t.lift].join()
      if (last === key) return
      last = key
      seam(image,t,radius,length)
      context.putImageData(image,0,0)
    },
    clear() { canvas.remove() },
  }
}
