import { bevel } from '../shared/bevel.js'
import { localPixels } from '../../tokens/budget.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { diffuse, intersects, type Row as Ink } from './nav-rows.js'

type Row = Ink & { pinned?: boolean }

interface Surface {
  left: number
  top: number
  w: number
  h: number
  r: number
  header: boolean
  icon?: boolean
  pull?: DOMMatrixReadOnly
}

/** Only explicitly marked, short, plain-text lists participate. Rows retain
 * their own typeface, physical text origin, cell width and separator side. */
function measure(list: HTMLElement, viewport: DOMRect, y: number, table: boolean): Row[] {
  const rows = table ? list.querySelectorAll('tbody th,tbody td') : list.children
  if (rows.length > 32) return []
  const range = document.createRange()
  const result: Row[] = []
  for (const row of rows) {
    if (!(row instanceof HTMLElement) || row.childElementCount ||
      row.closest('[data-private],[contenteditable],[hidden],textarea,select,input,output')) continue
    const value = row.textContent?.trim() ?? ''
    if (value.length > 96) continue
    const bounds = row.getBoundingClientRect()
    if (!bounds.width || !bounds.height) continue
    range.selectNodeContents(row)
    const label = range.getBoundingClientRect()
    const css = getComputedStyle(row)
    if (css.visibility !== 'visible' || css.opacity === '0' && !row.hasAttribute('data-vq-heading')) continue
    const top = parseFloat(css.borderTopWidth)
    const bottom = parseFloat(css.borderBottomWidth)
    const item: Row = {
      top: bounds.top - viewport.top + y, bottom: bounds.bottom - viewport.top + y,
      left: bounds.left - viewport.left, width: bounds.width,
      x: label.left - viewport.left, y: label.top + label.height / 2 - viewport.top + y,
      advance: Math.min(label.width,bounds.width), value,
      font: css.fontStyle + ' ' + css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily,
      ink: css.color, rule: top ? css.borderTopColor : css.borderBottomColor,
      line: top || -bottom
    }
    if (row.hasAttribute('data-vq-heading')) item.heading = row
    if (table && css.position === 'sticky') item.pinned = true
    result.push(item)
  }
  return result
}

function surfaces(nodes: HTMLElement[], port: DOMRect, table: boolean): Surface[] {
  const result: Surface[] = []
  for (const node of nodes) {
    const rect = node.getBoundingClientRect()
    if (rect.width < 1 || rect.height < 1) continue
    const w = rect.width, h = rect.height
    const left = rect.left - port.left
    const top = rect.top - port.top
    const last = result[0]
    if (table && last) {
      const right = Math.max(last.left + last.w, left + w)
      last.left = Math.min(last.left, left)
      last.w = right - last.left
    } else {
      const radius = parseFloat(getComputedStyle(node).borderTopLeftRadius) || 0
      const r = Math.min(w / 2, h / 2, radius)
      const icon = node.classList.contains('vq-nav-icon')
      const matrix = icon && node.style.getPropertyValue('--vq-pull')
      if (matrix && node.dataset.vqFlex === '') {
        const pull = new DOMMatrixReadOnly(matrix)
        const width = w * Math.hypot(pull.a,pull.c), height = h * Math.hypot(pull.b,pull.d)
        result.push({left: left + (w-width)/2 + pull.e, top: top + (h-height)/2 + pull.f,
          w: width, h: height, r, header: table, icon, pull})
      } else result.push({ left, top, w, h, r, header: table, icon })
    }
  }
  return result
}

function contour(ctx: CanvasRenderingContext2D, panel: Surface, inset: number) {
  const x = panel.w / 2 - inset, y = panel.h / 2 - inset
  const r = Math.max(0, panel.r - inset)
  if (panel.pull) {
    const {a,b,c,d} = panel.pull
    ctx.save()
    ctx.transform(a,b,c,d,0,0)
    ctx.moveTo(r,0)
    ctx.arc(0,0,r,0,Math.PI*2)
    ctx.restore()
    return
  }
  ctx.moveTo(-x + r, -y)
  ctx.arcTo(x, -y, x, y, r)
  ctx.arcTo(x, y, -x, y, r)
  ctx.arcTo(-x, y, -x, -y, r)
  ctx.arcTo(-x, -y, x, -y, r)
  ctx.closePath()
}

function drawRows(ctx: CanvasRenderingContext2D, rows: Row[], x: number, y: number) {
  for (const row of rows) {
    if (row.line) {
      ctx.fillStyle = row.rule
      ctx.fillRect(row.left - x, (row.line > 0 ? row.top : row.bottom) - y, row.width, row.line)
    }
    if (!row.value) continue
    ctx.font = row.font
    ctx.fillStyle = row.ink
    const alpha = ctx.globalAlpha
    if (row.heading) ctx.globalAlpha *= Number(row.heading.style.getPropertyValue('--vq-heading-opacity') || 1)
    ctx.fillText(row.value, row.x - x, row.y - y, row.advance)
    ctx.globalAlpha = alpha
  }
}

// Preserve a faint, magnified trace of the opt-in rows. Tabular headings
// retain diffuse colour alone to avoid printing values through their labels.
function scatter(ctx: CanvasRenderingContext2D, panel: Surface, rows: Row[], x: number, y: number) {
  ctx.save()
  ctx.beginPath()
  if (panel.header) ctx.rect(-panel.w/2,-panel.h/2,panel.w,panel.h)
  else contour(ctx,panel,0)
  ctx.clip()
  if (panel.icon) {
    ctx.save()
    ctx.globalAlpha = .42
    ctx.scale(1.019,1.045)
    drawRows(ctx,rows,x,y)
    ctx.restore()
  }
  for (const row of rows) {
    if (!row.value || !row.advance) continue
    ctx.save()
    ctx.translate(row.x + row.advance/2 - x,row.y - y)
    ctx.scale(row.advance * .68 + 9,17)
    ctx.globalAlpha = (panel.header || panel.icon ? .14 : .045) * Number(row.heading?.style.getPropertyValue('--vq-heading-opacity') || 1)
    diffuse(ctx,row.ink)
    ctx.restore()
  }
  ctx.restore()
}

/** Sample successively shallower interior points toward the perimeter.
 * No copy of the screen or readback of page pixels is involved. */
function bend(ctx: CanvasRenderingContext2D, panel: Surface, rows: Row[], scroll: number, fine: boolean) {
  const { left, top, w, h, header } = panel
  const active = rows.filter(row => intersects(row,panel,scroll))
  if (!active.length) return
  const depth = Math.min(header ? 7 : 11, h / 3, w / 3)
  const steps = fine ? 7 : 4, x = left + w / 2, y = top + h / 2
  ctx.save()
  ctx.translate(x, y)
  scatter(ctx,panel,active,x,scroll+y)
  for (let i = 0; i < steps; i++) {
    const a = depth * i / steps, b = depth * (i + 1) / steps
    const weight = 1 - (i + .5) / steps
    const ray = bevel(1-weight)
    const displacement = ray.inward * (fine ? 13 : 11)
    ctx.save()
    ctx.beginPath()
    if (header) ctx.rect(-w / 2, h / 2 - b, w, b - a)
    else {
      contour(ctx, panel, a)
      contour(ctx, panel, b)
    }
    ctx.clip('evenodd')
    if (i===0) {
      ctx.save()
      ctx.scale(header ? 1 : .94,1-depth*ray.outward/h)
      ctx.globalAlpha = ray.weight; drawRows(ctx,active,x,scroll+y)
      ctx.restore()
    }
    ctx.scale(header ? 1 : 1 + displacement * 2 / w, 1 + displacement * 2 / h)
    ctx.globalAlpha = weight * (header ? .58 : .86)
    drawRows(ctx, active, x, scroll + y)
    ctx.restore()
  }
  ctx.restore()
}

// A horizontal pan translates the values, but not the frozen first column.
function pan(rows: Row[], delta: number) {
  for (const row of rows) if (!row.pinned) {
    row.left += delta
    row.x += delta
  }
}

function renderer(list: HTMLElement, bar: HTMLElement, holder: HTMLElement) {
  const table = bar.tagName === 'THEAD'
  const targets = Array.from(bar.querySelectorAll<HTMLElement>(table ? 'th' : '.vq-nav-crumbs > .vq-btn,.vq-playing,.vq-track-tabs'))
  if (!targets.length) targets.push(bar)
  let rows: Row[] | undefined
  let left = 0
  let canvas: HTMLCanvasElement | undefined
  let height = 0
  const release = () => {
    if (canvas) {
      canvas.remove()
      canvas.width = canvas.height = 0
    }
    rows = canvas = undefined
    height = 0
  }
  const draw = (y: number, fine: boolean, dirty: boolean) => {
    if (table && y<=0) return false
    const port = list.getBoundingClientRect()
    if (!port.width || !port.height || port.bottom < 0 || port.top > innerHeight) return false
    const panels = surfaces(targets, port, table)
    if (!panels.length) return false
    const offset = list.scrollLeft
    if (!rows || dirty) rows = measure(list, port, y, table)
    else if (offset !== left) pan(rows,left-offset)
    left = offset
    const ink = rows
    if (!panels.some(p => ink.some(row => intersects(row,p,y)))) return false
    const top = Math.floor(Math.min(...panels.map(panel => panel.top)))
    const bottom = Math.max(...panels.map(panel => panel.top + panel.h))
    if (dirty || !canvas || bottom - top > height) {
      // A bucket grows only when necessary during one gesture. Never allocate
      // the whole scrolling viewport or resize the backing store each frame.
      height = Math.ceil((bottom - top) / 16) * 16
      if (!canvas) canvas = document.createElement('canvas')
      const budget = fine ? localPixels.fineScroll : localPixels.scroll
      const density = Math.min(devicePixelRatio, fine ? 1.75 : 1, Math.sqrt(budget / (port.width * height)))
      const w = Math.max(1, Math.floor(port.width * density)), h = Math.max(1, Math.floor(height * density))
      if (canvas.width !== w) canvas.width = w
      if (canvas.height !== h) canvas.height = h
      canvas.style.height = height + 'px'
      if (!canvas.parentElement) holder.append(canvas)
    }
    const ctx = canvas.getContext('2d')
    if (!ctx) return false
    canvas.style.transform = 'translateY(' + top + 'px)'
    ctx.setTransform(canvas.width / port.width, 0, 0, canvas.height / height, 0, -top * canvas.height / height)
    ctx.clearRect(0, top, port.width, height)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    for (const panel of panels) bend(ctx, panel, rows, y, fine)
    return true
  }
  const moving = () => (targets[0] === bar ? targets : [bar,...targets]).some(el => el.getAnimations?.().some(animation =>
    animation.playState === 'running' && animation.effect?.getTiming().iterations !== Infinity))
  return { draw, release, moving }
}

// A visible bar retains only its bounded optical strip. Invalidate cached ink
// when the source changes, and release it when the bar leaves the viewport.
function observe(list: HTMLElement, bar: HTMLElement, signal: AbortSignal, update: () => void, stop: () => void) {
  const source = new MutationObserver(entries => {
    // The heading fade, pointer light and sticky wallpaper coordinates do
    // not change row metrics. A change of sticky ink is observed separately.
    if (entries.every(entry => entry.attributeName === 'style' && entry.target instanceof HTMLElement &&
      (entry.target === bar || entry.target.matches('[data-vq-heading],thead *') ||
        entry.target.tagName === 'TBODY' && entry.target.style.length === 1 && entry.target.style.getPropertyValue('--vq-covered') ||
        entry.target.hasAttribute('data-vq-pin') && entry.target.style.length === 2 &&
          entry.target.style.getPropertyValue('--vq-cell-port') && entry.target.style.getPropertyValue('--vq-cell-paper') ||
        entry.target.matches('[data-track]') && entry.target.hasAttribute('data-vq-lit')))) return
    if (entries.some(entry => entry.attributeName === 'data-private' || entry.attributeName === 'contenteditable')) stop()
    update()
  })
  // A sort can finish after the child-list mutation was sampled.
  if (bar.tagName==='THEAD') list.addEventListener('vq-surface-settled',update,{signal})
  source.observe(list, { childList: true, subtree: true, characterData: true,
    attributeFilter:['hidden','data-vq-reflect','data-vq-pin','data-private','contenteditable','dir','class','aria-current','style'] })
  source.observe(bar, { attributeFilter: ['data-compact','data-seeking'] })
  for (let parent = list.parentElement; parent; parent = parent.parentElement) {
    source.observe(parent,{ attributeFilter: parent === document.documentElement ?
      ['data-theme','data-accent','data-private','contenteditable','dir'] :
      ['hidden','data-private','contenteditable','dir'] })
  }
  const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(update)
  size?.observe(list,{box:'border-box'})
  size?.observe(bar)
  const view = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    if (entries[entries.length - 1]?.isIntersecting) update()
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
}

export function reflection(list: HTMLElement, bar: HTMLElement, signal: AbortSignal) {
  if (!list.hasAttribute('data-vq-reflect') || !list.parentElement) return () => undefined
  const layer = document.createElement('span')
  const holder = document.createElement('span')
  layer.className = 'vq-nav-reflection'
  layer.setAttribute('aria-hidden', 'true')
  layer.append(holder)
  list.parentElement.append(layer)
  const paint = renderer(list,bar,holder)
  let frame = 0, dirty = true
  const stop = () => {
    cancelFrame(frame)
    frame = 0
    paint.release()
  }
  function permitted() {
    return !signal.aborted && glassAllowed() &&
      list.hasAttribute('data-vq-reflect') && !list.closest('[data-private],[contenteditable],[hidden]')
  }
  function draw(y: number) {
    cancelFrame(frame)
    frame = 0
    if (!permitted()) return stop()
    if (!paint.draw(y,document.documentElement.dataset.tier === 'L2',dirty)) paint.release()
    holder.style.setProperty('--vq-scroll-y', -y + 'px')
    dirty = false
    if (paint.moving()) frame = requestFrame(follow)
  }
  function follow() {
    draw(list.scrollTop)
  }
  function update() {
    dirty = true
    if (!permitted()) return stop()
    if (!frame) frame = requestFrame(follow)
  }
  observe(list,bar,signal,update,stop)
  // Read the gesture matrix without invalidating the list's cached text metrics.
  // Light changes also touch style, but only a pull changes the projection.
  for (const icon of bar.querySelectorAll<HTMLElement>('.vq-nav-icon')) {
    let last = ''
    const skin = new MutationObserver(() => {
      const next = icon.style.getPropertyValue('--vq-pull')
      if (last === next) return
      last = next
      if (!frame && permitted()) frame = requestFrame(follow)
    })
    skin.observe(icon,{attributeFilter:['style']})
    signal.addEventListener('abort',() => skin.disconnect(),{once:true})
  }
  watchPreferences(update,signal)
  signal.addEventListener('abort',() => layer.remove(),{once:true})
  if (typeof IntersectionObserver === 'undefined') update()
  return draw
}
