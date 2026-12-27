import { bevel } from '../shared/bevel.js'
import { tab, dock, compactTab, compactDock } from '../../tokens/geometry.js'
import { localPixels } from '../../tokens/budget.js'
import { limitDetail } from '../../dom/pressure.js'
// Local, explicitly supplied paths and short labels only. Rasterize the
// selected variants once on a CPU surface. Never read the page or the GPU.
function glyph(ctx: CanvasRenderingContext2D, item: HTMLElement, x: number, height: number, unit: number) {
  const icon = item.querySelector('svg')
  const d = icon?.querySelector('path')?.getAttribute('d')
  const text = item.textContent
  if (!text || text.length > 64) return false
  const style = getComputedStyle(item)
  const size = parseFloat(style.fontSize)
  ctx.font = (icon ? style.fontWeight : '500') + ' ' + style.fontSize + ' ' + style.fontFamily
  const extent = ctx.measureText(text).width
  if (extent > unit - 2 || size > (icon ? 15 : 22)) return false
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  if (!icon) {
    ctx.fillText(text, x, height / 2 + .8)
    return extent / 2 + 2
  }
  if (!d || icon.getAttribute('viewBox') !== '0 0 24 24') return false
  ctx.fillText(text, x, height / 2 + 14.5)
  ctx.save()
  ctx.translate(x - 14, (height - 28 - size * 1.2 - 2) / 2)
  ctx.scale(28 / 24, 28 / 24)
  ctx.lineCap = ctx.lineJoin = 'round'
  ctx.lineWidth = Number(icon.getAttribute('stroke-width')) || 1.8
  const path = new Path2D(d)
  if (icon.hasAttribute('data-solid-icon')) ctx.fill(path, 'evenodd')
  else ctx.stroke(path)
  ctx.restore()
  return Math.max(16, extent / 2 + 2)
}

function artwork(items: HTMLElement[], unit: number, height: number, rtl: boolean) {
  const density = window.devicePixelRatio > 2 ? 2.5 : 2
  const source = document.createElement('canvas')
  const w = source.width = Math.ceil(unit * items.length * density)
  const h = source.height = Math.ceil(height * density)
  const ink = source.getContext('2d', { willReadFrequently: true })
  if (!ink) return
  ink.scale(density, density)
  let extent = 0
  for (const [index, item] of items.entries()) {
    const center = (rtl ? items.length - index - .5 : index + .5) * unit
    const size = glyph(ink, item, center, height, unit)
    if (!size) return
    extent = Math.max(extent, size)
  }
  const mask = ink.getImageData(0, 0, w, h).data
  source.width = source.height = 0
  return { mask, density, extent, w, h }
}

function make(shell: HTMLElement, rim: HTMLElement) {
  if (typeof Path2D !== 'function') return
  const { width: unit, height } = shell.getBoundingClientRect()
  const items = Array.from(rim.querySelectorAll<HTMLElement>('.vq-nav-print > span'))
  const count = items.length
  const tab = shell.parentElement?.getAttribute('role') === 'tablist'
  if (count < 2 || unit < 42 || unit > (tab ? 165 : 114) || unit * count > 380) return
  if (tab ? height < 28 || height > 44 : height < 40 || height > 64) return
  const style = getComputedStyle(shell)
  const rtl = style.direction === 'rtl'
  const icon = items[0]?.querySelector('svg')
  if (!tab && !icon) return
  const rgb = (icon ? getComputedStyle(icon) : style).color.match(/^rgb\((\d+), (\d+), (\d+)\)$/)
  if (!rgb) return
  const color = rgb.slice(1).map(Number)
  const sheet = artwork(items, unit, height, rtl)
  if (!sheet) return
  const canvas = document.createElement('canvas')
  const optical = document.documentElement.dataset.tier === 'L2'
  const density = Math.min(window.devicePixelRatio > 1 ? (optical ? 2.55 : 2) : 1.5,
    Math.sqrt(localPixels.glyph / (unit * height * 2.05)))
  canvas.width = Math.ceil(unit * density * 1.45)
  canvas.height = Math.ceil(height * density * 1.38)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const image = ctx.createImageData(canvas.width, canvas.height)
  canvas.style.cssText = 'display:block;width:100%;height:100%'
  rim.append(canvas)
  shell.dataset.prism = ''
  return { tab, wide:!!shell.closest('[data-vq-navigation=wide]'), ctx, canvas, unit, height, count, rtl, color, sheet, image, pixels: image.data,
    dark: document.documentElement.dataset.theme === 'dark', dispersion: 0 }
}
type Dock = NonNullable<ReturnType<typeof make>>

function alpha(sheet: Dock['sheet'], x: number, y: number) {
  if (x < 0 || y < 0 || x >= sheet.w - 1 || y >= sheet.h - 1) return 0
  const u = x | 0, v = y | 0, dx = x - u, dy = y - v
  const i = (v * sheet.w + u) * 4 + 3, j = i + sheet.w * 4, m = sheet.mask
  return (m[i]! * (1 - dx) + m[i + 4]! * dx) * (1 - dy) + (m[j]! * (1 - dx) + m[j + 4]! * dx) * dy
}

// A ray near a cap bends towards its normal in both axes. Offset the
// red/green samples slightly on opposite sides of that same normal.
function pixel(d: Dock, i: number, x: number, y: number, nx: number, ny: number, power: number) {
  const { sheet, pixels: data, color } = d
  const ink = alpha(sheet, x, y)
  if (!d.dispersion || power <= .05) return writeInk(d, i, ink)
  const split = power * d.dispersion
  const r = alpha(sheet, x + nx * split, y + ny * split)
  const g = alpha(sheet, x - nx * split, y - ny * split)
  const opacity = .45 * ink + .55 * Math.max(ink, r, g)
  if (opacity < 1) return
  const bg = d.dark ? 42 : 255
  data[i] = bg - (bg - color[0]!) * (.58 * r + .28 * ink + .14 * g) / opacity
  data[i + 1] = bg - (bg - color[1]!) * (.66 * g + .34 * ink) / opacity
  data[i + 2] = bg - (bg - color[2]!) * ink / opacity
  data[i + 3] = opacity
}

// The underlying bar is a second, wider capsule. Its upper and lower
// edges start to show through the lifted lens where it overhangs the bar.
function rail(d: Dock, i: number, distance: number, depth: number, lift: number) {
  if (distance < -1 || depth < 0) return
  const fade = Math.min(1, distance + 1, depth * 1.7) * lift
  const data = d.pixels
  // Trace the overhang back across the rim of the supporting capsule.
  // Its shadow is strongest just inside the white lip.
  const contact = Math.max(0,Math.min(1,(depth-.65)*.74,1.4-depth/6))
  const fringe = Math.max(0,1-Math.abs(distance-depth*.65-1.1)*.34)
  const gray = d.dark ? 129 : d.tab ? 255 : 89
  data[i] = gray + 35 * fringe
  data[i + 1] = gray + 19 * (1-fringe)
  data[i + 2] = gray + 8 + 42 * (1-fringe)
  data[i + 3] = fade * contact * (d.dark ? 44 : 49)
}

// The outer return sees the neighbouring label before the transmitted
// ray reaches it. Use the same opt-in alpha field for both paths.
function refract(d:Dock, top:number, bottom:number, u:number, center:number, y:number,
  nx:number,ny:number,t:number,distance:number,lift:number) {
  const ray = bevel(t)
  const power = lift*ray.inward
  const offset = distance*power*(2.7-.87*nx*nx)
  const v = y - ny*offset
  pixel(d,top,u-nx*offset,center-v,nx,-ny,power*1.68)
  pixel(d,bottom,u-nx*offset,center+v,nx,ny,power*1.68)
  if (ray.z >= 0) return
  const back = distance*ray.outward
  const gain = ray.weight * Math.min(1,-3*ray.z)*lift
  const col = u+nx*back, row = y+ny*back
  if (!d.pixels[top+3]) writeInk(d,top,alpha(d.sheet,col,center-row)*gain)
  if (!d.pixels[bottom+3]) writeInk(d,bottom,alpha(d.sheet,col,center+row)*gain)
}

function writeInk(d: Dock, i: number, a: number) {
  if (a < 1) return
  d.pixels[i] = d.color[0]!
  d.pixels[i + 1] = d.color[1]!
  d.pixels[i + 2] = d.color[2]!
  d.pixels[i + 3] = a
}

function paint(d: Dock, slot: number, lift: number, strain: number) {
  const { image, sheet, unit, height, count } = d
  d.dispersion = limitDetail() ? 0 : sheet.density * (d.tab ? d.dark ? .38 : .3 : d.dark ? .66 : .74)
  const selected = d.rtl ? count - slot - 1 : slot
  const model = d.wide ? (d.tab ? tab : dock) : (d.tab ? compactTab : compactDock)
  const w = unit * (model.width + lift * model.growth + strain * model.stretch)
  const h = height * (1 + lift * model.rise - strain * model.squeeze)
  const pitch = unit * (1 + model.spread * lift)
  const scale = 1 + model.zoom * lift
  const radius = Math.min(w, h) / 2, straight = w / 2 - radius
  const band = Math.min(12, radius * .45)
  const inv = sheet.density / scale
  const railRadius = height / 2 + 1.6
  const railFlat = count * pitch / 2 - railRadius + (d.tab ? 0 : 7)
  d.pixels.fill(0)
  const cols = image.width, rows = image.height, center = sheet.h / 2 - .5
  // The capsule is vertically symmetric. Compute its normal and the bar
  // intersection once per pair; the two samples of the artwork stay distinct.
  for (let col = 0; col < cols; col++) {
    const x = w * ((col + .5) / cols - .5)
    const k = Math.round(selected + x / pitch)
    const local = x + (selected - k) * pitch
    // Live DOM text spans the central band of a tab. Only its last 9px
    // at either curved end use the CPU projection.
    const blank = (d.tab && Math.abs(x) < w / 2 - 9) ||
      k < 0 || k >= count || Math.abs(local) > sheet.extent * scale + 15
    const end = Math.max(0, Math.abs((selected - (count - 1) / 2) * pitch + x) - railFlat)
    const u = (k + .5) * unit * sheet.density + local * inv - .5
    const dx = x - Math.max(-straight, Math.min(straight, x))
    for (let row = 0; row < rows / 2; row++) {
      const y = h * (.5 - (row + .5) / rows)
      const edge = (end ? Math.sqrt(end * end + y * y) : y) - railRadius
      if (blank && edge < -1) break
      const length = Math.sqrt(dx * dx + y * y)
      if (length > radius + 1) continue
      const top = (row * cols + col) * 4, bottom = ((rows - row - 1) * cols + col) * 4
      const depth = radius - length
      if (edge >= -1) {
        rail(d, top, edge, depth, lift)
        rail(d, bottom, edge, depth, lift)
      }
      if (blank) continue
      if (depth > band) {
        writeInk(d, top, alpha(sheet, u, center - y * inv))
        writeInk(d, bottom, alpha(sheet, u, center + y * inv))
        continue
      }
      refract(d,top,bottom,u,center,y*inv,dx/length,y/length,depth/band,band*inv,lift)
    }
  }
  d.ctx.putImageData(image, 0, 0)
}

export function labelProjection(bar: HTMLElement, signal: AbortSignal) {
  const shell = bar.querySelector<HTMLElement>('.vq-nav-glass')
  const rim = shell?.querySelector<HTMLElement>('.vq-nav-rim')
  if (!shell || !rim || !bar.matches('.vq-nav-dock, [role=tablist]')) return
  let dock: Dock | undefined
  let skipped = false
  let last: [number, number, number] | undefined
  const theme = new MutationObserver(() => {
    if (dock && last) {
      const state = last
      clear()
      render(...state)
    }
  })
  function clear() {
    theme.disconnect()
    last = undefined
    if (dock) {
      dock.canvas.remove()
      delete shell!.dataset.prism
      dock.canvas.width = dock.canvas.height = 0
      dock = undefined
    }
    skipped = false
  }
  signal.addEventListener('abort', clear, { once: true })
  window.addEventListener('resize', clear, { signal })
  function render(slot: number, lift: number, stretch: number) {
    if (lift < .008) return clear()
    if (skipped) return
    if (!dock) {
      try { dock = make(shell!, rim!) } catch { skipped = true; return }
      if (!dock) { skipped = true; return }
      theme.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'data-accent'] })
      theme.observe(rim!.querySelector('.vq-nav-print')!, { childList:true })
      dock.canvas.addEventListener('contextlost', clear, { once: true })
    }
    last = [slot, lift, stretch]
    paint(dock, slot, lift, stretch)
  }
  return render
}
