// Optional colour swatches are shared with the optical sampler. No DOM or media capture.
let paper: HTMLCanvasElement | undefined
let night = false

function swatch(dark: boolean) {
  const sheet = document.createElement('canvas')
  const ctx = sheet.getContext('2d')
  if (!ctx) return
  sheet.width = 416
  sheet.height = 208
  const tint = (colors: string[], x: number, y: number, w: number, h: number) => {
    const gradient = ctx.createLinearGradient(x, y, w, h)
    colors.forEach((value, index) => gradient.addColorStop(index / (colors.length - 1), value))
    return gradient
  }
  ctx.fillStyle = tint(dark ? ['#171923','#28284b','#266284'] : ['#fdfdff','#dee2fd','#98d9ff'],0,0,390,120)
  ctx.fillRect(0,0,416,208)
  ctx.fillStyle = tint(dark ? ['#1e2a56','#295b91','#182844'] : ['#b6caff','#8fceff','#ebf6ff'],74,76,206,174)
  ctx.beginPath()
  ctx.moveTo(0,95)
  ctx.bezierCurveTo(132,248,251,-12,416,44)
  ctx.lineTo(416,208)
  ctx.lineTo(0,208)
  ctx.fill()
  ctx.fillStyle = tint(dark ? ['#313777','#7b607d','#372957'] : ['#b2bdfd','#ffe0e9','#cbbdff'],234,107,299,202)
  ctx.beginPath()
  ctx.moveTo(138,208)
  ctx.bezierCurveTo(178,104,368,168,416,20)
  ctx.lineTo(416,208)
  ctx.fill()
  return sheet
}

export function backdrop() {
  const root = document.documentElement
  if (!root.hasAttribute('data-scenery') || root.dataset.contrast === 'true' || root.dataset.solid === 'true') return
  const dark = root.dataset.theme === 'dark'
  if (!paper || night !== dark) paper = swatch(night = dark)
  return paper
}

export function scenery(signal: AbortSignal) {
  const root = document.documentElement
  let current: HTMLCanvasElement | undefined
  function update() {
    const next = backdrop()
    if (current === next) return
    current = next
    if (next) root.style.setProperty('--lab-paper', 'url("' + next.toDataURL() + '")')
    else {
      root.style.removeProperty('--lab-paper')
      paper = undefined
    }
  }
  const view = new MutationObserver(update)
  view.observe(root, { attributeFilter: ['data-scenery','data-theme','data-solid','data-contrast'] })
  signal.addEventListener('abort', () => view.disconnect(), { once: true })
  update()
}

export interface Rect { x: number, y: number, w: number, h: number }
// A zoom changes only the texture inside a fixed, centred photo frame.
// Both its own toolbar and the sticky header use the same live factor.
const zooms = new WeakMap<HTMLImageElement,number>()
export function scaleCover(img: HTMLImageElement, zoom: number) {
  if (zooms.get(img) === zoom) return
  zooms.set(img,zoom)
  img.style.transform = 'scale(' + zoom + ')'
}
export const coverZoom = (img: HTMLImageElement) => zooms.get(img) ?? 1

interface Sample extends Rect {
  ink: string
  radius: number
  font?: string
  text?: string
  cover?: HTMLImageElement
  position?: number
  crop?: number
  clip?: Rect
}

// Keep the mirror local to public fixture labels. In particular, generated
// captions, document text, project previews, outputs and filenames are not sources.
const labels = /* @__PURE__ */ [
  '.lab-pair-water', '.lab-pair [data-thread-title]', '.lab-pair [data-thread-subtitle]',
  '.lab-pair [data-thread-body]', '.lab-pair [data-thread-body] strong',
  '.lab-pair [data-thread-body] li > span', '.lab-pair [data-added]', '.lab-pair [data-removed]',
  '.lab-heading h3', '.lab-heading h3 span', '.vq-actions .vq-btn', '.vq-chip > button',
  '.vq-adjust-switch > span:first-child', '.vq-adjust-header > span:first-child', '.vq-adjust-slot > span',
  '.vq-adjust-switch .vq-adjust-axis', '.vq-adjust-range .vq-adjust-path', '.vq-adjust-range .vq-adjust-fill',
  '.vq-checks label', '.vq-nav-folders summary', '.vq-nav-folders .vq-btn', '.vq-nav-tools .vq-btn',
  '.vq-nav-rail [data-vq-sample]', '.vq-tab-view [role=tabpanel] > *', '.vq-nav-split [data-dock] button',
  '[data-vq-reflect] > :is(div,strong,[data-track])', '[data-vq-reflect] td', '.vq-nav-route nav a', '.vq-glass-source',
  '.vq-data-field', '.vq-data-list label :is(span,small)', '.vq-table tbody :is(td,th)', '.vq-order [data-name]',
  '.vq-page-strip > span', '.vq-split span:not([role])', '.vq-data-meter strong',
].join(',')
const studio = /* @__PURE__ */ [
  '.song-play img[data-cover]', '.song-library h2', '.song-caption > *', '.song-time', '.song-album',
  '.var-frame img[data-art]', '.var-example h2', '.var-ruler > span', '.var-row', '.var-actions .vq-btn span',
  '.var-studio .vq-adjust-slot > span', '.var-studio .vq-checks label', '.var-hint',
  '.pjt-tree-body summary', '.pjt-open span:first-of-type', '.pjt-tabs button > span:last-child',
].join(',')
const excluded = '[data-private],[contenteditable],input,textarea,select,output,[hidden],dialog,[popover],.vq-float,' +
  '.vq-password,.vq-drop,.vq-data-file,.pjt-input,.pjt-sample,.var-caption,#doc-stage'
const ports = '.song-sleeves,.var-frame,.vq-nav-scroll,.vq-data-scroll,.vq-page-content,.pjt-tree-body,.pjt-tabs'

function position(box: DOMRect) {
  return { x: box.left + scrollX, y: box.top + scrollY, w: box.width, h: box.height }
}

function viewport(port: Element) {
  const clip = position(port.getBoundingClientRect())
  // The sticky heading hides rows that have scrolled behind it.
  if (port.matches('.vq-nav-table,.vq-data-scroll')) {
    const h = port.querySelector('thead')?.getBoundingClientRect().height || 0
    clip.y += h
    clip.h -= h
  }
  return clip
}

export function intersects(a: Rect, b: Rect) {
  return a.w > 0 && a.h > 0 && a.y < b.y + b.h && a.y + a.h > b.y && a.x < b.x + b.w && a.x + a.w > b.x
}

// The projected backdrop uses a 16 px sampling margin around the panel.
export function overlaps(port: Element | Rect, area?: Rect) {
  if (!area) return true
  return intersects(port instanceof Element ? position(port.getBoundingClientRect()) : port, {
    x:area.x - 16, y:area.y - 16, w:area.w + 32, h:area.h + 32
  })
}

function geometry(el: HTMLElement, css: CSSStyleDeclaration, rect: Rect): Sample | undefined {
  if (el instanceof HTMLImageElement) {
    if (!el.complete || !el.naturalWidth || !/^data:image\/(?:webp|svg\+xml);base64,/.test(el.src)) return
    const position = parseFloat(css.objectPosition.split(' ')[1] ?? '50')/100
    return { ...rect, ink:'', radius: parseFloat(css.borderRadius) || 0, cover:el,position }
  }
  // The label column contributes a soft band. Never copy a file name or
  // its text into the glass buffer.
  if (el.matches('.lab-pair [data-thread-body] li > span')) {
    return { ...rect, y:rect.y + rect.h / 4, h:rect.h / 2, ink:'rgba(148,148,150,.40)', radius:rect.h / 4 }
  }
  if (el.matches('.lab-pair [data-thread-body]')) {
    return { ...rect, ink:css.backgroundColor, radius:parseFloat(css.borderRadius) || 0 }
  }
  if (el.matches('.vq-adjust-axis')) {
    const ink = css.getPropertyValue(el.querySelector('input:checked') ? '--vq-switch-on' : '--vq-adjust-track')
    const h = el.querySelector<HTMLElement>('.vq-adjust-path')?.offsetHeight || rect.h
    return { ...rect, y:rect.y + (rect.h - h) / 2, h, ink, radius:h / 2 }
  }
  if (el.matches('.vq-adjust-path')) {
    const pad = -parseFloat(getComputedStyle(el,'::before').left) || 0
    return { ...rect, x:rect.x - pad, w:rect.w + pad * 2, ink:css.getPropertyValue('--vq-adjust-rail'), radius:rect.h / 2 }
  }
  if (el.matches('.vq-adjust-fill')) {
    const scale = parseFloat(css.getPropertyValue('--vq-progress'))
    const w = isFinite(scale) && el.closest('[data-adjust=slider]') ? rect.w * scale / 100 : rect.w
    return { ...rect, x:rect.x + (css.direction === 'rtl' ? rect.w - w : 0), w, ink:css.backgroundColor, radius:rect.h / 2 }
  }
  const node = Array.from(el.childNodes).find(child => child.nodeType === Node.TEXT_NODE && child.textContent?.trim())
  const text = node?.textContent?.trim()
  if (!node || !text || text.length > 96) return
  const range = document.createRange()
  range.selectNodeContents(node)
  const runs = range.getClientRects()
  if (runs.length !== 1) return
  const run = position(runs[0]!)
  return { ...run, w:Math.min(rect.w,run.w), ink:css.color, radius:0, text,
    font:css.fontStyle + ' ' + css.fontWeight + ' ' + css.fontSize + ' ' + css.fontFamily }
}

// Public scroll ports clip their own children. Cache only a strip near the
// panel, in document coordinates, so ordinary page scroll needs no reflow.
export function measure(area: Rect, cards: WeakMap<Element,Rect>) {
  const rows: Sample[] = []
  const clips = new Map<Element, Rect>()
  function sample(el: HTMLElement) {
    if (el.closest(excluded)) return
    const rect = position(el.getBoundingClientRect())
    if (!intersects(rect,area)) return
    const css = getComputedStyle(el)
    if (css.visibility !== 'visible' || css.opacity === '0') return
    const port = el.closest(ports)
    let clip: Rect | undefined
    if (port) {
      clip = clips.get(port) ?? viewport(port)
      clips.set(port,clip)
      if (!intersects(rect,clip)) return
    }
    if (el.matches('.vq-glass-source')) {
      // Preserve the area of a button behind a floating panel, not just its ink.
      const face = getComputedStyle(el,'::before').backgroundColor
      rows.push({ ...rect, ink:face, radius:parseFloat(css.borderRadius) || rect.h / 2 })
    }
    if (el.matches('.lab-pair [data-thread-body] strong')) {
      rows.push({ ...rect, ink:css.backgroundColor, radius:0 })
    }
    const box = clip && el instanceof HTMLImageElement && zooms.has(el) ? clip : rect
    const item = geometry(el,css,box)
    if (!item) return
    if (clip) item.clip = clip
    rows.push(item)
  }
  const scene = document.getElementById('lab-studio')
  if (scene && !scene.hidden) scene.querySelectorAll<HTMLElement>(studio).forEach(sample)
  else for (const group of document.querySelectorAll<HTMLElement>('.lab-section')) {
    if (!intersects(position(group.getBoundingClientRect()),area)) continue
    for (const item of group.querySelectorAll<HTMLElement>(':scope > h2,.lab-card')) {
      if (!item.classList.contains('lab-card')) { sample(item); continue }
      const rect = position(item.getBoundingClientRect())
      if (!intersects(rect,area) || item.closest(excluded)) continue
      cards.set(item,rect)
      const css = getComputedStyle(item)
      if (css.visibility !== 'visible') continue
      rows.push({ ...rect, ink:css.backgroundColor, radius:parseFloat(css.borderRadius) || 0,
        crop:parseFloat(css.backgroundPositionX) / 100 || 0 })
      const source = item.querySelector(':scope > .lab-stage[data-private]')
        ? item.querySelector(':scope > .lab-heading') : item
      source?.querySelectorAll<HTMLElement>(labels).forEach(sample)
    }
  }
  return rows
}

type Brush = CanvasRenderingContext2D
export function box(p: Brush, x: number, y: number, w: number, h: number, radius: number) {
  p.beginPath()
  if (p.roundRect) p.roundRect(x, y, w, h, Math.max(0,radius))
  else p.rect(x, y, w, h)
}

export function paintScene(p: Brush, scene: Sample[], area: Rect, dark: boolean) {
  const art = backdrop()
  let zoomable = false
  p.fillStyle = dark ? '#1e1e1f' : '#fafafb'
  p.fillRect(-16,-16,area.w + 32,area.h + 32)
  p.textBaseline = 'middle'
  p.textAlign = 'left'
  const halo = { x:area.x - 16,y:area.y - 16,w:area.w + 32,h:area.h + 32 }
  for (const item of scene) {
    if (!intersects(item,halo)) continue
    const x = item.x - area.x, y = item.y - area.y
    const { w, h, clip, cover } = item
    if (clip) {
      p.save()
      box(p,clip.x - area.x,clip.y - area.y,clip.w,clip.h,0)
      p.clip()
    }
    if (cover) {
      zoomable ||= zooms.has(cover)
      p.save()
      box(p,x,y,w,h,item.radius)
      p.clip()
      if (cover.complete && cover.naturalWidth) {
        const scale = coverZoom(cover) * Math.max(w / cover.naturalWidth,h / cover.naturalHeight)
        const width = scale*cover.naturalWidth, height = scale*cover.naturalHeight
        p.drawImage(cover,x+(w-width)/2,y+(h-height)*(item.position ?? .5),width,height)
      }
      p.restore()
    } else if (item.text && item.font) {
      p.fillStyle = item.ink
      p.font = item.font
      p.fillText(item.text,x,y + h / 2,w)
    } else {
      p.fillStyle = item.ink
      box(p,x,y,w,h,item.radius)
      p.fill()
      if (art && item.crop !== undefined) {
        p.save()
        p.clip()
        p.drawImage(art,x - item.crop * .35 * w,y,w * 1.35,h)
        p.restore()
      }
    }
    if (clip) p.restore()
  }
  return zoomable
}
