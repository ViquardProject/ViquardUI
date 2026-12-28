import type { Rect } from './scenery.js'

type Brush = CanvasRenderingContext2D
export interface Shape extends Rect { radius: number }

interface Grid {
  width: number
  height: number
  dx: number
  dy: number
  sx: number
  sy: number
}

const stride = 8
const eta = 1 / 1.47

// A shallow cap meeting a flat reading surface. The optical distance is
// shorter than on a clear lens. Both rays use the same 3D normal (m*n,1).
// The opposing view ray comes down the z axis. The reflected ray looks
// outward at the approved 16px margin, modelled as a shallow environment.
function ray(table: Float32Array, i: number, grid: Grid, x: number, y: number,
  nx: number, ny: number, inset: number, depth: number) {
  const t = Math.max(0,inset/depth)
  const u = 1 - (t < .075 ? .0375 + t*t/.15 : t)
  const q = Math.sqrt(1 - u*u)
  const m = .6*u*u/q
  const cos = 1/Math.sqrt(1 + m*m), sin = m*cos
  const through = Math.sqrt(1 - eta*eta*sin*sin)
  const slope = sin*(through - eta*cos)/(cos*through + eta*sin*sin)
  const bend = depth * (2.35 + .3*(Math.acos(u) + u*q)) * slope
  const radial = 2*sin*cos, z = 2*cos*cos - 1
  const bounce = inset + radial*(9 - 4*z)
  const key = Math.max(0,radial*(-.51*nx - .82*ny) + .25*z)
  const fill = Math.max(0,radial*(.54*nx + .8*ny) + .19*z)
  const cover = Math.min(1,.5 + inset*Math.min(grid.dx,grid.dy))
  const mask = 1 - t*t*(3 - 2*t)
  table[i+1] = (x+16 - nx*bend)*grid.sx - .5
  table[i+2] = (y+16 - ny*bend)*grid.sy - .5
  table[i+3] = (x+16 + nx*bounce)*grid.sx - .5
  table[i+4] = (y+16 + ny*bounce)*grid.sy - .5
  table[i+5] = .036 + .964*(1 - cos)**5
  table[i+6] = .54*key**12 + .21*fill**14 - .043*(1-ny)*Math.sin(t*Math.PI)
  table[i+7] = 255 * cover * mask
}

// Distances are in CSS pixels, even if the capped X and Y resolutions
// differ. On straight walls the tangential coordinate stays unchanged.
function trace(grid: Grid, shape: Shape, depth: number, table: Float32Array, i: number) {
  const { width,height,dx,dy } = grid
  const halfX = shape.w/2, halfY = shape.h/2
  const r = Math.min(halfX,halfY,Math.max(0,shape.radius))
  const startX = Math.max(0,Math.floor(shape.x*dx)), startY = Math.max(0,Math.floor(shape.y*dy))
  const endX = Math.min(width,Math.ceil((shape.x + shape.w)*dx))
  const endY = Math.min(height,Math.ceil((shape.y + shape.h)*dy))
  const margin = Math.max(r,depth)
  const midLeft = Math.max(startX,Math.ceil((shape.x + margin)*dx - .5))
  const midRight = Math.min(endX,Math.ceil((shape.x + shape.w - margin)*dx - .5))
  for (let row=startY; row<endY; row++) {
    const y = (row+.5)/dy, v = y - shape.y - halfY
    const qy = Math.abs(v) - halfY + r
    for (let col=startX; col<endX; col++) {
      // Skip the flat reading area. On a straight top or bottom wall all
      // pixels in a row share the same optics apart from their x position.
      if (col === midLeft && midRight > midLeft) {
        if (halfY - Math.abs(v) < depth) {
          ray(table,i,grid,0,y,0,Math.sign(v),halfY - Math.abs(v),depth)
          const first = i
          for (; col<midRight; col++,i+=stride) {
            const tx = ((col+.5)/dx+16)*grid.sx - .5
            table[i] = (row*width + col)*4
            table[i+1] = table[i+3] = tx
            table[i+2] = table[first+2]!
            table[i+4] = table[first+4]!
            table[i+5] = table[first+5]!
            table[i+6] = table[first+6]!
            table[i+7] = table[first+7]!
          }
        }
        col = midRight-1
        continue
      }
      const x = (col+.5)/dx, u = x - shape.x - halfX
      const qx = Math.abs(u) - halfX + r
      const a = Math.max(0,qx), b = Math.max(0,qy)
      const d = Math.sqrt(a*a + b*b)
      const inset = r - d - Math.min(0,Math.max(qx,qy))
      if (inset >= depth || inset*Math.min(dx,dy) <= -.5) continue
      const nx = Math.sign(u) * (d > 0 ? a/d : Number(qx >= qy))
      const ny = Math.sign(v) * (d > 0 ? b/d : Number(qx < qy))
      table[i] = (row*width + col)*4
      ray(table,i,grid,x,y,nx,ny,inset,depth)
      i += stride
    }
  }
  return i
}

// Store only the two narrow perimeter bands. At most the area of the
// enclosing rectangles is covered, including a texel of antialiasing.
function prepare(grid: Grid, shapes: Shape[], depth: number) {
  const count = shapes.reduce((total, shape) => {
    const w = Math.min(grid.width,Math.ceil(shape.w*grid.dx)+1)
    const h = Math.min(grid.height,Math.ceil(shape.h*grid.dy)+1)
    const band = Math.ceil(depth*Math.max(grid.dx,grid.dy)) + 2
    return total + Math.min(w*h,2*band*(w+h))
  },0)
  const table = new Float32Array(count*stride)
  let used = 0
  for (const shape of shapes) {
    used = trace(grid,shape,Math.min(depth,shape.h*.22,shape.w*.22),table,used)
  }
  return table.subarray(0,used)
}

function bilinear(data: Uint8ClampedArray, pitch: number, i: number, u: number, v: number) {
  const a = data[i]! + u*(data[i+4]! - data[i]!)
  const b = data[i+pitch]! + u*(data[i+pitch+4]! - data[i+pitch]!)
  return a + v*(b-a)
}

function paint(table: Float32Array, image: ImageData, out: Uint8ClampedArray, strength: number, shift: number, dark: boolean) {
  const { width,height,data } = image
  const pitch = 4*width
  for (let i=0; i<table.length; i+=stride) {
    const index = table[i]!
    const x = Math.max(0,Math.min(width-1.001,table[i+1]!))
    const y = Math.max(0,Math.min(height-1.001,table[i+2]!))
    const rx = Math.max(0,Math.min(width-1.001,table[i+3]!))
    const ry = Math.max(0,Math.min(height-1.001,table[i+4]! + shift))
    const left = Math.floor(x), top = Math.floor(y), side = Math.floor(rx), row = Math.floor(ry)
    const a = left*4 + top*pitch, b = side*4 + row*pitch
    const u = x-left, v = y-top, ru = rx-side, rv = ry-row
    const f = table[i+5]!, light = dark ? Math.min(0,table[i+6]!) : table[i+6]!
    for (let c=0; c<3; c++) {
      const through = bilinear(data,pitch,a+c,u,v)
      const bounce = bilinear(data,pitch,b+c,ru,rv)
      const value = through + f*(bounce-through)
      out[index+c] = value + light*(light > 0 ? 255-value : value)
    }
    out[index+3] = table[i+7]! * strength
  }
}

// The source is a CPU canvas painted solely by paintScene. Its pixels are
// replaced each redraw, then used as scratch space for source-over compositing.
// Only the geometry and the output buffer survive a scroll. No page capture.
export function projection(dst: Brush, source: Brush) {
  let cache: { key: string, table: Float32Array, output: ImageData } | undefined
  return (area: Rect, shapes: Shape[], strength: number, shift: number, fine: boolean, dark = false) => {
    const { width, height } = dst.canvas
    const { width:w, height:h } = source.canvas
    if (w < 2 || h < 2) return
    const key = [width,height,w,h,area.w,area.h,fine,...shapes.map(s => [s.x,s.y,s.w,s.h,s.radius])].join('/')
    const sy = h/(area.h+32)
    if (key !== cache?.key) {
      const grid = { width,height,dx:width/area.w,dy:height/area.h,sx:w/(area.w+32),sy }
      cache = { key,table:prepare(grid,shapes,fine ? 9 : 8),output:dst.createImageData(width,height) }
    }
    let image: ImageData
    try { image = source.getImageData(0,0,w,h) }
    catch { return } // Keep the diffuse layer if the browser declines local reads.
    paint(cache.table,image,cache.output.data,strength,shift*sy,dark)
    source.putImageData(cache.output,0,0)
    dst.drawImage(source.canvas,0,0,width,height,0,0,area.w,area.h)
  }
}
