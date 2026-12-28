import { returnScale } from './curve.js'

// Local, explicitly admitted gallery surfaces. No document capture or form
// state serialization. Only the intersecting fragments live in the lens.
const zones = '.lab-card,.lab-section>h2,#lab-title,#lab-sidebar,.lab-tools'
const blocked = 'script,style,template,dialog,iframe,object,embed,textarea,video,canvas,audio,img,' +
  '[hidden],[contenteditable],[data-private],.vq-password,.vq-drop,.vq-data-file,' +
  ':is(#C24,#C27,#C36) .lab-stage'
const attributes = /^(class|role|style|hidden|dir|lang|type|disabled|aria-(checked|current|pressed|selected|expanded)|data-[a-z-]+)$/

function project(el: Element): Element | null {
  if (el.matches(blocked)) return null
  if (el instanceof SVGSVGElement) return el.cloneNode(true) as Element
  if (!(el instanceof HTMLElement)) return null
  // Mask uncontrolled fields. No input.value, filenames, selection, links,
  // event handlers or live media are brought into the mirror.
  if (el instanceof HTMLInputElement && !['checkbox', 'radio', 'range'].includes(el.type)) {
    const field = document.createElement('span')
    field.className = el.className
    return field
  }
  const copy = document.createElement(el.localName)
  for (const { name, value } of el.attributes) {
    if (attributes.test(name)) copy.setAttribute(name, value)
  }
  if (el.id === 'lab-sidebar' || el.id === 'lab-title') copy.id = el.id
  if (el instanceof HTMLInputElement && copy instanceof HTMLInputElement) copy.checked = el.checked
  for (const node of el.childNodes) {
    if (node.nodeType === Node.TEXT_NODE) copy.append(node.textContent ?? '')
    else if (node instanceof Element) {
      const child = project(node)
      if (child) copy.append(child)
    }
  }
  return copy
}

function surface(host: HTMLElement, className: string) {
  const container = document.createElement('span')
  container.className = className
  container.setAttribute('aria-hidden', 'true')
  container.inert = true
  const root = container.attachShadow({ mode: 'closed' })
  const style = document.createElement('style')
  const sheet = document.querySelector<HTMLStyleElement>('head > style')!
  style.textContent = sheet.textContent + `
    :host { font: 1rem -apple-system,BlinkMacSystemFont,"Segoe UI",sans-serif;
      text-align:left; color:var(--vq-ink); background: var(--lab-bg); }
    *,*::before,*::after {pointer-events:none!important;animation:none!important;transition:none!important}
    .lab-tools {color:white;background:#284dc6}
    #lab-title {font-size:1.65rem}
    .lab-section {margin:0}
    @media(max-width:650px){#lab-title{font-size:1.27rem}}`
  root.append(style)
  host.append(container)
  return { container, root }
}

interface Region {
  el: HTMLElement
  box: DOMRect
  fixed: boolean
  pair?: HTMLElement[]
}

function duplicate(el: HTMLElement) {
  const wrapper = document.createElement('div')
  const subtree = project(el)
  if (subtree) wrapper.append(subtree)
  if (el.tagName === 'H2') wrapper.className = 'lab-section'
  wrapper.style.cssText = 'position:absolute;top:0;left:0;margin:0;overflow:hidden'
  if (subtree instanceof HTMLElement) {
    subtree.style.cssText += ';position:relative;inset:auto;margin:0;width:100%;height:100%'
  }
  return wrapper
}

function arrange(region: Region, x: number, y: number, size: number, roots: ShadowRoot[]) {
  const { box, fixed } = region
  const left = box.left - x - (fixed ? 0 : window.scrollX)
  const top = box.top - y - (fixed ? 0 : window.scrollY)
  if (left > size || top > size || left + box.width < 0 || top + box.height < 0) {
    region.pair?.forEach(el => el.remove())
    delete region.pair
    return
  }
  if (!region.pair) {
    const item = duplicate(region.el)
    item.style.width = box.width + 'px'
    item.style.height = box.height + 'px'
    region.pair = roots.map((root, i) => {
      const layer = i === 0 ? item : item.cloneNode(true) as HTMLElement
      root.append(layer)
      return layer
    })
  }
  for (const el of region.pair) el.style.transform = `translate3d(${left}px,${top}px,0)`
}

function bounds() {
  const regions: Region[] = []
  for (const el of document.querySelectorAll<HTMLElement>(zones)) {
    const box = el.getBoundingClientRect()
    if (!box.width || !box.height) continue
    const fixed = el.id === 'lab-sidebar'
    if (fixed && getComputedStyle(el).visibility === 'hidden') continue
    if (!fixed) {
      box.x += window.scrollX
      box.y += window.scrollY
    }
    regions.push({ el, box, fixed })
  }
  return regions
}

export function reader(host: HTMLElement, refresh: () => void) {
  const view = surface(host.querySelector('.lab-zoom')!, 'lab-reading')
  // The intersecting cards also supply the part immediately outside the
  // lens. Use the same return-ray map as the photo, without admitting any
  // new elements or mirroring the text at a fixed vertical offset.
  const echo = surface(host.querySelector('.lab-return')!, 'lab-reading')
  echo.container.style.transform = 'scale(' + returnScale + ')'
  const roots = [view.root, echo.root]
  let regions = bounds()
  let stale = false
  const observer = new MutationObserver(records => {
    if (records.every(r => host.contains(r.target))) return
    stale = true
    refresh()
  })
  const resize = window.ResizeObserver ? new ResizeObserver(() => { stale = true; refresh() }) : null
  for (const { el } of regions) {
    observer.observe(el, { subtree: true, childList: true, characterData: true, attributes: true,
      attributeFilter: ['aria-pressed', 'aria-selected', 'aria-current', 'hidden', 'open'] })
    resize?.observe(el)
  }
  function clear() {
    for (const region of regions) region.pair?.forEach(el => el.remove())
  }
  function draw(x: number, y: number, size: number) {
    if (stale) {
      regions = boundsAfterClear()
      stale = false
    }
    for (const region of regions) arrange(region, x, y, size, roots)
  }
  function boundsAfterClear() {
    const next = bounds()
    clear()
    return next
  }
  return { draw, release() {
    observer.disconnect()
    resize?.disconnect()
    view.container.remove()
    echo.container.remove()
  } }
}
