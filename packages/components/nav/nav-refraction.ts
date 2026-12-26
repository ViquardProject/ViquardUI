import { localPixels } from '../../tokens/budget.js'
import { glassAllowed, watchPreferences } from '../../dom/preferences.js'
import { followLayout } from '../../dom/transitions.js'
import { diffuse, indexRows, intersects, stripInk, observeRows, type Row } from './nav-rows.js'

interface Surface {
  node: HTMLElement
  radius: number
  left: number
  top: number
  w: number
  h: number
  r: number
  header: boolean
  icon?: boolean
  pull?: DOMMatrixReadOnly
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
        result.push({node, radius, left: left + (w-width)/2 + pull.e, top: top + (h-height)/2 + pull.f,
          w: width, h: height, r, header: table, icon, pull})
      } else result.push({ node, radius, left, top, w, h, r, header: table, icon })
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
  if (ctx.roundRect) { ctx.roundRect(-x,-y,2*x,2*y,r); return }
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
    const alpha = ctx.globalAlpha
    if (row.heading) ctx.globalAlpha *= Number(row.heading.style.getPropertyValue('--vq-heading-opacity') || 1)
    if (row.glyph) row.glyph(ctx,row.x - x,row.y - y)
    else {
      ctx.font = row.font
      ctx.fillStyle = row.ink
      ctx.fillText(row.value, row.x - x, row.y - y, row.advance)
    }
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
  const fill = rows[0]?.sheet
  if (!fill) ctx.clip()
  if (!panel.header) {
    ctx.save()
    ctx.globalAlpha = panel.icon ? .42 : .235
    ctx.scale(1.019,1.045)
    if (fill) fill(ctx,x,y)
    else drawRows(ctx,rows,x,y)
    ctx.restore()
  }
  if (fill) ctx.clip()
  for (const row of rows) {
    if (!row.value || !row.advance) continue
    ctx.save()
    ctx.translate(row.x + row.advance/2 - x,row.y - y)
    ctx.scale(row.advance * .68 + 9,17)
    ctx.globalAlpha = .14 * Number(row.heading?.style.getPropertyValue('--vq-heading-opacity') || 1)
    if (row.halo) ctx.drawImage(row.halo,-1,-1,2,2)
    else diffuse(ctx,row.ink)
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
  const steps = fine ? 7 : 4
  const x = left + w / 2, y = top + h / 2
  ctx.save()
  ctx.translate(x, y)
  scatter(ctx,panel,active,x,scroll+y)
  for (let i = 0; i < steps; i++) {
    const a = depth * i / steps, b = depth * (i + 1) / steps
    const weight = 1 - (i + .5) / steps
    const displacement = weight * weight * (fine ? 5.6 : 4.5)
    ctx.save()
    ctx.beginPath()
    if (header) ctx.rect(-w / 2, h / 2 - b, w, b - a)
    else {
      contour(ctx, panel, a)
      contour(ctx, panel, b)
    }
    const fill = active[0]?.sheet
    if (!fill) ctx.clip('evenodd')
    ctx.scale(header ? 1 : 1 + displacement * 2 / w, 1 + displacement * 2 / h)
    ctx.globalAlpha = weight * (header ? .58 : .86)
    if (fill) fill(ctx,x,scroll+y)
    else drawRows(ctx, active, x, scroll + y)
    ctx.restore()
  }
  ctx.restore()
}

function bitmap(holder: HTMLElement) {
  let canvas: HTMLCanvasElement | undefined
  let height = 0, lastTop = NaN
  const release = () => {
    if (canvas) {
      canvas.remove()
      canvas.width = canvas.height = 0
      canvas = undefined
    }
    height = 0
    lastTop = NaN
  }
  const draw = (port: DOMRect, panels: Surface[], rows: Row[], y: number, fine: boolean, dirty: boolean, reserve = 0) => {
    const top = Math.floor(Math.min(...panels.map(panel => panel.top)))
    const bottom = Math.max(...panels.map(panel => panel.top + panel.h))
    const needed = Math.max(bottom - top, reserve)
    if (dirty || !canvas || needed > height) {
      // Reserve the final strip once when a compact dock opens. Growing
      // through each intermediate bucket clears the backing store mid-flight.
      height = Math.ceil(needed / 16) * 16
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
    if (top !== lastTop) canvas.style.transform = 'translateY(' + top + 'px)'
    lastTop = top
    ctx.setTransform(canvas.width / port.width, 0, 0, canvas.height / height, 0, -top * canvas.height / height)
    ctx.clearRect(0, top, port.width, height)
    ctx.textBaseline = 'middle'
    ctx.textAlign = 'left'
    for (const panel of panels) bend(ctx, panel, rows, y, fine)
    return true
  }
  return { draw, release }
}

// During expansion the scrollport stays put. Follow each finite transform
// using the same WAAPI progress, including a nested player's counter-scale.
// Anchor at the observed position in case the document itself has scrolled.
function movingPanel(panel: Surface, follow: ReturnType<typeof followLayout>) {
  const track = follow()
  if (!track || track.animation.playState !== 'running') return
  const { animation, at } = track
  const progress = () => animation.effect?.getComputedTiming().progress
  const start = at(progress() ?? 0)
  const x = panel.left + panel.w / 2 - start.x, y = panel.top + panel.h / 2 - start.y
  const shape = (p: number) => {
    const box = at(p)
    return { ...panel, left:x + box.x - box.w/2, top:y + box.y - box.h/2,
      w:box.w, h:box.h, r:Math.min(panel.radius, box.w/2, box.h/2) }
  }
  const end = shape(1)
  return { end, sample() {
    const current = follow()
    if (current && current !== track) return
    // finished clears the projection before rAF. The measured destination
    // is still valid on landing, but never after a cancellation or retarget.
    if (animation.playState === 'finished') return end
    if (!current || animation.playState !== 'running') return
    const p = progress()
    return p == null ? undefined : shape(p)
  } }
}

// The wide dock can fit entirely in the list's top padding at rest.
// Route swaps must not force layout until a scroll or resize closes the gap.
function renderer(list: HTMLElement, bar: HTMLElement, holder: HTMLElement, signal: AbortSignal) {
  const table = bar.tagName === 'THEAD'
  const targets = Array.from(bar.querySelectorAll<HTMLElement>(table ? 'th' : '.vq-nav-crumbs > .vq-btn,.vq-playing,.vq-track-tabs'))
  if (!targets.length) targets.push(bar)
  const watches = new Map(targets.map(node => [node, followLayout(node,signal)]))
  const strip = bitmap(holder)
  let visible: ReturnType<typeof indexRows> | undefined
  const dock = bar.matches('[data-adaptive],.vq-nav-player')
  let ink: ReturnType<typeof stripInk> | undefined
  let onScreen = false, aboveRows = false, compact = false, seeking = false, advance: (() => boolean) | undefined
  function release() {
    visible = advance = ink = undefined
    strip.release()
  }
  function draw(y: number, fine: boolean, dirty: boolean) {
    aboveRows = false
    compact = bar.hasAttribute('data-compact')
    seeking = bar.hasAttribute('data-seeking')
    advance = undefined
    const port = list.getBoundingClientRect()
    onScreen = port.width > 0 && port.height > 0 && port.bottom > 0 && port.top < innerHeight
    if (!onScreen) return false
    const panels = surfaces(targets, port, table)
    if (!panels.length) return false
    if (!y && dock) {
      const padding = parseFloat(getComputedStyle(list).paddingTop)
      aboveRows = panels.every(panel => panel.top + panel.h <= padding)
      if (aboveRows) return false
    }
    if (!visible || dirty) {
      ink = undefined
      visible = indexRows(list, port, y, table)
    }
    const tracks = panels.map(panel => movingPanel(panel,watches.get(panel.node)!))
    const moving = tracks.some(Boolean)
    const source = visible(moving ? panels.concat(tracks.map((track,i) => track?.end ?? panels[i]!)) : panels,port,y)
    if (!source.length) return false
    let rows = source
    if (dock || moving) {
      if (!ink?.covers(source,fine)) ink = stripInk(source,fine)
      rows = source.map(ink.get)
    }
    if (moving) advance = () => {
      const next = tracks.map((track,i) => track ? track.sample() : panels[i])
      if (!next.every((panel): panel is Surface => !!panel)) return false
      if (tracks.every((track,i) => !track || next[i] === track.end)) {
        advance = undefined
        if (!next.some(panel => rows.some(row => intersects(row,panel,y)))) { release(); return true }
      }
      return strip.draw(port,next,rows,y,fine,false)
    }
    const end = tracks.length === 1 ? tracks[0]?.end : undefined
    const reserve = end ? end.top + end.h - Math.floor(end.top) : 0
    return strip.draw(port,panels,rows,y,fine,dirty,reserve)
  }
  const moving = () => onScreen && (!!advance || (targets[0] === bar ? targets : [bar,...targets]).some(el => el.getAnimations?.().some(animation =>
    animation.playState === 'running' && animation.effect?.getTiming().iterations !== Infinity)))
  const following = () => !!advance && compact === bar.hasAttribute('data-compact') && seeking === bar.hasAttribute('data-seeking')
  return { draw, release, moving, following, advance: () => advance?.(), aboveRows: () => aboveRows }
}

export function reflection(list: HTMLElement, bar: HTMLElement, signal: AbortSignal, schedule: () => void) {
  if (!list.hasAttribute('data-vq-reflect') || !list.parentElement) return () => undefined
  const layer = document.createElement('span')
  const holder = document.createElement('span')
  layer.className = 'vq-nav-reflection'
  layer.setAttribute('aria-hidden', 'true')
  layer.append(holder)
  list.parentElement.append(layer)
  const paint = renderer(list,bar,holder,signal)
  let left = 0, dirty = true, changed = true, offset = NaN
  function permitted(direct = false) {
    return !signal.aborted && (direct || visible()) && glassAllowed() &&
      list.hasAttribute('data-vq-reflect') && !list.closest('[data-private],[contenteditable],[hidden]')
  }
  function draw(position?: number, direct = false) {
    const allowed = permitted(direct)
    if (!allowed && position === undefined) return
    if (allowed && !changed && position === undefined && paint.advance()) return paint.following() ? schedule() : undefined
    const y = position ?? Math.max(0, Math.min(list.scrollTop, list.scrollHeight - list.clientHeight))
    if (allowed) {
      const x = list.scrollLeft
      if (!paint.draw(y,document.documentElement.dataset.tier === 'L2',dirty || left !== x)) paint.release()
      if (paint.moving()) schedule()
      dirty = changed = false
      left = x
    }
    if (offset !== y) holder.style.setProperty('--vq-scroll-y', -y + 'px')
    offset = y
  }
  function geometry() {
    // The synchronous layout swap already measured these animated boxes.
    // Ignore its delayed attribute/size echoes. Source and viewport changes
    // must still invalidate the sampled rows even during an active swap.
    // Visibility can arrive after the queued continuation has already
    // exited. Resume the same strip without remeasuring the animation.
    if (!dirty && paint.following()) return schedule()
    changed = true
    if (permitted()) schedule()
    else paint.release()
  }
  function update() { dirty = true; geometry() }
  const visible = observeRows(list,bar,signal,update,geometry,paint)
  // Read the gesture matrix without invalidating the list's cached text metrics.
  // Light changes also touch style, but only a pull changes the projection.
  for (const icon of bar.querySelectorAll<HTMLElement>('.vq-nav-icon')) {
    let last = ''
    const skin = new MutationObserver(() => {
      const next = icon.style.getPropertyValue('--vq-pull')
      if (last === next) return
      last = next
      if (permitted()) schedule()
    })
    skin.observe(icon,{attributeFilter:['style']})
    signal.addEventListener('abort',() => skin.disconnect(),{once:true})
  }
  watchPreferences(update,signal)
  signal.addEventListener('abort',() => layer.remove(),{once:true})
  if (visible()) update()
  return draw
}
