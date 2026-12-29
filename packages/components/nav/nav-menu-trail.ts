import { controlMotion as motion } from '../../tokens/index.js'
import { interruption, watchMotion } from '../../dom/preferences.js'
import { glassAllowed as motionAllowed } from '../../dom/preferences.js'
// Optional material installs a reversible reveal for fine pointers.
export const desktopMenu: {
  enter: (node: HTMLElement) => void
  leave?: (node: HTMLElement, ghost: HTMLElement) => Animation
} = {
  enter: node => watchMotion(node.animate([{ opacity: 0 }, { opacity: 1 }], motion.fade.ms))
}

/** Copy only displayed command labels and local line icons. No live controls or IDs leave their host. */
function label(button: HTMLElement) {
  const row = document.createElement('span')
  row.className = 'vq-fade-row'
  for (const key of ['data-section', 'data-no-icon', 'data-location', 'data-danger']) {
    const value = button.getAttribute(key)
    if (value !== null) row.setAttribute(key, value)
  }
  if (button.hasAttribute('data-back')) row.setAttribute('data-return', '')
  if (button.hasAttribute('data-branch')) row.setAttribute('data-chevron','')
  if (button.matches(':disabled,[aria-disabled=true]')) row.setAttribute('aria-disabled','true')
  for (const part of button.childNodes) {
    if (part instanceof Text) row.append(part.data)
    if (part instanceof HTMLElement && part.tagName === 'KBD') {
      const key = document.createElement('kbd')
      key.textContent = part.textContent
      row.append(key)
    }
    if (!(part instanceof SVGSVGElement)) continue
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    for (const attr of ['width', 'height', 'viewBox', 'stroke-width', 'stroke-linecap', 'stroke-linejoin']) {
      if (part.hasAttribute(attr)) svg.setAttribute(attr, part.getAttribute(attr)!)
    }
    if (part.style.visibility === 'hidden' || button.matches('[data-location]:not([aria-current])')) svg.style.visibility = 'hidden'
    const symbol = part.querySelector('use')
    const href = symbol && symbol.getAttribute('href')
    if (href && /^#[a-z][a-z0-9-]*$/i.test(href) &&
      document.querySelector('symbol'+href)) {
      const use = document.createElementNS(svg.namespaceURI,'use')
      use.setAttribute('href',href)
      svg.setAttribute('fill','currentColor')
      svg.append(use)
      row.append(svg)
      continue
    }
    svg.setAttribute('stroke', 'currentColor')
    svg.setAttribute('fill', 'none')
    const path = document.createElementNS(svg.namespaceURI, 'path')
    const source = part.querySelector('path')
    if (source) path.setAttribute('d',source.getAttribute('d') || '')
    svg.append(path)
    row.append(svg)
  }
  if (button.matches('[aria-expanded=true]')) row.setAttribute('data-parent', '')
  else if (button.matches(':focus-visible,[data-chosen],[data-hover] button:hover:not([data-passing])')) row.setAttribute('data-lit', '')
  return row
}

/** Reserve a checkmark column only when this page has a current destination. */
export function alignDestinations(rows: readonly HTMLElement[]) {
  const checked = rows.some(item => !item.hidden && item.hasAttribute('aria-current'))
  for (const item of rows) {
    if (!item.hidden && item.hasAttribute('data-location')) item.toggleAttribute('data-no-icon', !checked)
  }
}

export { motionAllowed }

/** Keep the visible rows of every ancestor on one inert layer. */
export function parentPreview(panel: HTMLElement, history: readonly { previous: readonly HTMLElement[] }[]) {
  panel.querySelector(':scope > .vq-parent-preview')?.remove()
  const show = history.some(point => point.previous.length) && !panel.hasAttribute('data-fine') &&
    matchMedia('(pointer:coarse)').matches
  panel.toggleAttribute('data-stack', show)
  if (!show) return
  const strip = document.createElement('div')
  strip.className = 'vq-parent-preview'
  strip.setAttribute('aria-hidden', 'true')
  strip.inert = true
  for (const point of history) {
    if (!point.previous.length) continue
    const page = document.createElement('div')
    page.className = 'vq-parent-page'
    for (const item of point.previous) page.append(label(item))
    strip.append(page)
  }
  panel.prepend(strip)
}

function copyInk(panel: HTMLElement, closing: boolean) {
  const ink = document.createElement('div')
  ink.className = 'vq-menu-ink'
  const rows = panel.querySelectorAll<HTMLElement>(':scope > [role=menuitem]:not([hidden])')
  const top = panel.scrollTop
  const end = top + panel.clientHeight
  const strip = panel.querySelector<HTMLElement>(':scope > .vq-parent-preview')
  if (closing && strip && !top) ink.append(strip.cloneNode(true))
  if (rows[0] && panel.dataset.flow) ink.style.opacity = getComputedStyle(rows[0]).opacity
  for (const row of rows) {
    if (row.offsetTop + row.offsetHeight <= top || row.offsetTop >= end) continue
    const copy = label(row)
    copy.style.top = row.offsetTop - top + 'px'
    copy.style.height = row.offsetHeight + 'px'
    ink.append(copy)
  }
  return ink
}

export function menuTrail(signal: AbortSignal) {
  const ghosts = new Set<HTMLElement>()
  const watcher = interruption(clear, () => motionAllowed(true))
  function clear() {
    watcher.disconnect()
    for (const ghost of ghosts) ghost.remove()
    ghosts.clear()
  }
  signal.addEventListener('abort', clear, { once: true })
  function leave(panel: HTMLElement, type: 'side' | 'inline' | 'desktop' | 'touch', frames: Keyframe[], ms: number,
    current?: DOMRect) {
    if (!motionAllowed(true) || !panel.animate || signal.aborted || panel.hidden) return
    if (!motionAllowed()) { frames = [{ opacity: 1 }, { opacity: 0 }]; ms = motion.fade.ms }
    const box = current || panel.getBoundingClientRect()
    const ghost = document.createElement('div')
    ghost.setAttribute('aria-hidden', 'true')
    ghost.inert = true
    ghost.dir = getComputedStyle(panel).direction
    ghost.className = 'vq-nav-menu vq-menu-after' + (type === 'inline' ? '' : ' vq-menu-outline')
    ghost.classList.toggle('vq-commands',panel.classList.contains('vq-commands'))
    ghost.toggleAttribute('data-fine', panel.hasAttribute('data-fine'))
    ghost.dataset.depart = type
    if (panel.dataset.vqSpread) ghost.dataset.vqSpread = panel.dataset.vqSpread
    ghost.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`
    for (const property of ['--vq-environment', '--vq-stack-height']) {
      ghost.style.setProperty(property, panel.style.getPropertyValue(property))
    }
    // 色层固定在退场副本上。关键帧插值会在完全透明时丢掉深色菜单的 RGB。
    if (type === 'touch') {
      const live = panel.querySelector(':scope > .vq-menu-outline') ?? panel
      ghost.style.backgroundColor = getComputedStyle(live).backgroundColor
    }
    const ink = copyInk(panel, type === 'touch')
    ghost.toggleAttribute('data-stack', !!ink.querySelector('.vq-parent-preview'))
    ghost.append(ink)
    const owner = type === 'inline' ? panel : document.body
    owner.append(ghost)
    ghosts.add(ghost)
    watcher.start()
    const fine = type !== 'inline' && panel.hasAttribute('data-fine') && motionAllowed()
    const departure = fine && desktopMenu.leave && desktopMenu.leave(panel, ghost) || ghost.animate(frames, { duration: ms, fill: 'both' })
    if (type === 'touch') {
      const opacity = getComputedStyle(ink).opacity
      ink.animate([{ opacity }, { opacity, offset: .57 }, { opacity: 0 }],
        { duration: ms * .61, easing: 'linear', fill: 'both' })
    }
    const end = () => { ghost.remove(); ghosts.delete(ghost); if (!ghosts.size) watcher.disconnect() }
    departure.onfinish = departure.oncancel = end
    return ghost
  }
  return { leave, clear }
}
