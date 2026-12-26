import { localPixels } from '../../tokens/budget.js'

interface Bounds {
  top: number
  bottom: number
  left: number
  width: number
}

export interface Row extends Bounds {
  x: number
  y: number
  advance: number
  value: string
  font: string
  ink: string
  rule: string
  line: number
  heading?: HTMLElement
  glyph?: (ctx: CanvasRenderingContext2D, x: number, y: number) => void
  halo?: HTMLCanvasElement | undefined
}

export function diffuse(ctx: CanvasRenderingContext2D, color: string) {
  const ink = ctx.createRadialGradient(0,0,0,0,0,1)
  ink.addColorStop(0,color)
  ink.addColorStop(1,'transparent')
  ctx.fillStyle = ink
  ctx.fillRect(-1,-1,2,2)
}

// The type and colour stay fixed while the panel changes shape. Only the
// current strip's approved rows enter the cache. One small falloff texture
// per colour avoids rasterizing gradients inside animated clips on Gecko.
export function stripInk(rows: Row[], fine: boolean) {
  let available: number = localPixels.glyph
  const colors = new Map<string, HTMLCanvasElement>()
  const inks = new Map<Row,Row>()
  function halo(color: string) {
    const shared = colors.get(color)
    if (shared) return shared
    const size = fine ? 64 : 48
    if (available < size * size) return
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = size
    const ctx = canvas.getContext('2d')
    if (!ctx) return
    available -= size * size
    ctx.setTransform(size/2,0,0,size/2,size/2,size/2)
    diffuse(ctx,color)
    colors.set(color,canvas)
    return canvas
  }
  function raster(row: Row) {
    if (!row.value || !row.advance) return row
    const scale = fine ? 2 : 1.5
    const height = Math.ceil((row.bottom - row.top + 6) * scale)
    const width = Math.ceil((row.advance + 8) * scale)
    if (width * height > available || height < 1) return row
    const canvas = document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    if (!ctx) return row
    available -= width * height
    ctx.scale(scale,scale)
    ctx.font = row.font
    ctx.fillStyle = row.ink
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    const mid = height / (2 * scale)
    ctx.fillText(row.value,4,mid,row.advance)
    return { ...row, halo:halo(row.ink), glyph(target: CanvasRenderingContext2D, x: number, y: number) {
      target.drawImage(canvas,x - 4,y - mid,width / scale,height / scale)
    } }
  }
  for (const row of rows) inks.set(row,raster(row))
  return {
    covers: (source: Row[], detail: boolean) => fine === detail && source.every(row => inks.has(row)),
    get: (row: Row) => inks.get(row) ?? row
  }
}

interface Source extends Bounds {
  node: HTMLElement
  ink?: Row
}

interface Box { left: number; top: number; w: number; h: number }

export function intersects(row: Bounds, panel: Box, scroll: number) {
  return row.top < scroll + panel.top + panel.h && row.bottom > scroll + panel.top &&
    row.left < panel.left + panel.w && row.left + row.width > panel.left
}

function measure(source: Source, range: Range, port: DOMRect, y: number): Row | undefined {
  const { node, top, bottom, left, width } = source
  const value = node.textContent?.trim() ?? ''
  if (value.length > 96) return
  const css = getComputedStyle(node)
  const heading = node.hasAttribute('data-vq-heading')
  if (css.visibility !== 'visible' || css.opacity === '0' && !heading) return
  range.selectNodeContents(node)
  const label = range.getBoundingClientRect()
  const above = parseFloat(css.borderTopWidth)
  const below = parseFloat(css.borderBottomWidth)
  return {
    top, bottom, left, width, value,
    x: label.left - port.left, y: label.top + label.height / 2 - port.top + y,
    advance: Math.min(label.width,width),
    font: css.fontStyle + ' ' + css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily,
    ink: css.color, rule: above ? css.borderTopColor : css.borderBottomColor,
    line: above || -below, ...(heading && { heading: node })
  }
}

// Cache cell boxes in scroll coordinates. Resolve type, ink and text ranges
// only when a row actually passes under a surface. A route change discards
// this index, including all references to the previous page's text.
export function indexRows(list: HTMLElement, viewport: DOMRect, scroll: number, table: boolean) {
  const rows = table ? list.querySelectorAll('tbody th,tbody td') : list.children
  const sources: Source[] = []
  if (rows.length <= 32) for (const node of rows) {
    if (!(node instanceof HTMLElement) || node.childElementCount ||
      node.closest('[data-private],[contenteditable],[hidden],textarea,select,input,output')) continue
    const b = node.getBoundingClientRect()
    if (b.width && b.height) sources.push({ node, left: b.left - viewport.left, width: b.width,
      top: b.top - viewport.top + scroll, bottom: b.bottom - viewport.top + scroll })
  }
  return (panels: Box[], port: DOMRect, y: number) => {
    const result: Row[] = []
    let range: Range | undefined
    for (const row of sources) {
      if (!panels.some(panel => intersects(row,panel,y))) continue
      const ink = row.ink ?? measure(row,range ??= document.createRange(),port,y)
      if (ink) { row.ink = ink; result.push(ink) }
    }
    return result
  }
}

// A visible bar retains only its bounded optical strip. Invalidate cached ink
// when the source changes, and release it when the bar leaves the viewport.
export function observeRows(list: HTMLElement, bar: HTMLElement, signal: AbortSignal, update: () => void, geometry: () => void,
  paint: { release(): void, aboveRows(): boolean }) {
  const stop = paint.release
  const source = new MutationObserver(entries => {
    if (paint.aboveRows() && entries.every(entry => entry.type === 'childList' && entry.target === list)) return
    // The heading fade and the pointer light do not change the cached row ink.
    if (entries.every(entry => entry.attributeName === 'style' && entry.target instanceof HTMLElement &&
      (entry.target === bar || entry.target.matches('[data-vq-heading],thead *') ||
        entry.target.matches('[data-track]') && entry.target.hasAttribute('data-vq-lit')))) return
    if (entries.every(entry => entry.target === bar && entry.attributeName === 'data-compact')) return geometry()
    if (entries.some(entry => entry.attributeName === 'data-private' || entry.attributeName === 'contenteditable')) stop()
    update()
  })
  source.observe(list, { childList: true, subtree: true, characterData: true,
    attributeFilter:['hidden','data-vq-reflect','data-private','contenteditable','dir','class','aria-current','style'] })
  source.observe(bar, { attributeFilter: ['data-compact','data-seeking'] })
  for (let parent = list.parentElement; parent; parent = parent.parentElement) {
    source.observe(parent,{ attributeFilter: parent === document.documentElement ?
      ['data-theme','data-accent','data-private','contenteditable','dir'] :
      ['hidden','data-private','contenteditable','dir'] })
  }
  const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(entries => {
    if (entries.some(entry => entry.target === list)) update()
    else geometry()
  })
  size?.observe(list)
  size?.observe(bar)
  let visible = typeof IntersectionObserver === 'undefined'
  const view = visible ? null : new IntersectionObserver(entries => {
    visible = entries[entries.length - 1]!.isIntersecting
    if (visible) update()
    else stop()
  })
  view?.observe(list)
  window.addEventListener('resize',update,{signal})
  document.fonts?.addEventListener?.('loadingdone',update,{signal})
  if (!view) window.addEventListener('scroll',update,{signal,passive:true})
  signal.addEventListener('abort', () => {
    source.disconnect()
    size?.disconnect()
    view?.disconnect()
    stop()
  }, { once:true })
  return () => visible
}
