import { sampleGlass, dispersion, transferTables } from '../../packages/core/optics.js'
import { displayGain } from './backdrop-tone.js'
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

const stride = 10
const eta = 1 / 1.47

// A shallow cap meeting a flat reading surface. The optical distance is
// shorter than on a clear lens. Both rays use the same 3D normal (m*n,1).
// The opposing view ray comes down the z axis. The reflected ray looks
// outward at the approved 16px margin, modelled as a shallow environment.
function ray(table: Float32Array, i: number, grid: Grid, x: number, y: number,
  nx: number, ny: number, inset: number, depth: number) {
  // Coarse panes may pack 3–5 CSS px into one texel. Sample the
  // visible shoulder of an edge texel, so its exterior ray survives the
  // budget cap. The coverage still belongs to the full pixel footprint.
  const step = Math.hypot(nx/grid.dx,ny/grid.dy)
  const offset = Math.min(depth*.5,Math.max(0,step-1)*.5)
  const t = Math.max(0,(inset-offset)/(depth-offset))
  const u = 1 - (t < .075 ? .0375 + t*t/.15 : t)
  const q = Math.sqrt(1 - u*u)
  const m = .6*u*u/q
  const cos = 1/Math.sqrt(1 + m*m), sin = m*cos
  const through = Math.sqrt(1 - eta*eta*sin*sin)
  const slope = sin*(through - eta*cos)/(cos*through + eta*sin*sin)
  const height = depth * (2.55 + .3*(Math.acos(u) + u*q))
  const bend = height * slope
  const split = Math.min(.24,height*dispersion(sin,cos,through/eta))
  const radial = 2*sin*cos, z = 2*cos*cos - 1
  const bounce = inset + radial*(10 - 4*z)
  const key = Math.max(0,radial*(-.52*nx - .83*ny) + .2*z)
  const fill = Math.max(0,radial*(.63*nx + .75*ny) + .2*z)
  const cover = Math.max(0,Math.min(1,.5 + inset/step))
  const mask = 1 - t*t*(3 - 2*t)
  table[i+1] = (x+16 - nx*bend)*grid.sx - .5
  table[i+2] = (y+16 - ny*bend)*grid.sy - .5
  table[i+3] = (x+16 + nx*bounce)*grid.sx - .5
  table[i+4] = (y+16 + ny*bounce)*grid.sy - .5
  const rs = (eta*cos-through)/(eta*cos+through), rp = (cos-eta*through)/(cos+eta*through)
  table[i+5] = .5*(rs*rs+rp*rp)*Math.min(1,Math.max(0,-3*z))
  // A fine glint near the grazing angle followed by a narrow dark return.
  // Neither illumination term extends into the flat face.
  const trough = Math.max(0,1-Math.abs(t-.28)/.19)
  table[i+6] = .69*key**14 + .43*fill**12 - (.12-.05*ny)*trough*trough
  table[i+7] = 255 * cover * mask
  table[i+8] = nx*split*grid.sx
  table[i+9] = ny*split*grid.sy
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
            table[i+9] = table[first+9]!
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

function paint(table: Float32Array, image: ImageData, out: Uint8ClampedArray, strength: number,
  shift: number, dark: boolean, fine: boolean) {
  const lut = transferTables()
  for (let i=0; i<table.length; i+=stride) {
    const index = table[i]!
    const light = dark ? Math.min(0,table[i+6]!) : table[i+6]!
    sampleGlass(image,lut,out,index,table[i+1]!,table[i+2]!,fine ? table[i+8]! : 0,fine ? table[i+9]! : 0,
      table[i+3]!,table[i+4]! + shift,table[i+5]!,light)
    out[index+3] = table[i+7]! * strength
  }
}

// Choose foreground ink from a sparse local patch of the approved image.
// Hysteresis prevents switching twice near the threshold during a drag.
export function panelInk(scene: ImageData, previous: string | undefined, area?: Rect) {
  const { width,height,data } = scene
  // Exterior rays see a 16px margin. Those pixels must not change the
  // foreground of a short menu when it moves across a bright boundary.
  const left = area ? width*16/(area.w+32) : 0
  const top = area ? height*16/(area.h+32) : 0
  let sum = 0
  for (let y = 1; y < 8; y++) for (let x = 1; x < 12; x++) {
    const i = (Math.floor(top+y*(height-2*top)/8)*width + Math.floor(left+x*(width-2*left)/12))*4
    sum += .2126*data[i]! + .7152*data[i+1]! + .0722*data[i+2]!
  }
  return sum/77 < (previous === 'white' ? 138 : previous === 'black' ? 116 : 127) ? 'white' : 'black'
}

// Use the same transfer as the live backdrop on the small, diffused
// picture only. The original scene stays intact for the curved rim.
export function exposePaper(image:ImageData,ink:'black'|'white') {
  const {data}=image
  const base=ink==='white' ? 0 : 255
  for (let i=0;i<data.length;i+=4) {
    const y=(.2126*data[i]!+.7152*data[i+1]!+.0722*data[i+2]!)/255
    const gain=displayGain(y,ink)
    for (let j=i;j<i+3;j++) data[j]=base+(data[j]!-base)*gain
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
    paint(cache.table,image,cache.output.data,strength,shift*sy,dark,fine)
    source.putImageData(cache.output,0,0)
    dst.drawImage(source.canvas,0,0,width,height,0,0,area.w,area.h)
  }
}
