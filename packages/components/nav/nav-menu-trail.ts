import { motion } from '../../tokens/index.js'
import { interruption } from '../../dom/preferences.js'
import { glassAllowed as motionAllowed } from '../../dom/preferences.js'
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
    const href = part.querySelector('use')?.getAttribute('href')
    if (href && /^#[a-z][a-z0-9-]*$/i.test(href) &&
      document.getElementById(href.slice(1))?.localName === 'symbol') {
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
    path.setAttribute('d', part.querySelector('path')?.getAttribute('d') || '')
    svg.append(path)
    row.append(svg)
  }
  if (button.matches('[aria-expanded=true]')) row.setAttribute('data-parent', '')
  else if (button.matches(':focus-visible,[data-chosen],.vq-menu-column>:focus')) row.setAttribute('data-lit', '')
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
  if (rows[0]) ink.style.opacity = getComputedStyle(rows[0]).opacity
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
    ghost.style.cssText = `left:${box.left}px;top:${box.top}px;width:${box.width}px;height:${box.height}px`
    for (const property of ['--vq-environment', '--vq-stack-height']) {
      ghost.style.setProperty(property, panel.style.getPropertyValue(property))
    }
    const ink = copyInk(panel, type === 'touch')
    ghost.toggleAttribute('data-stack', !!ink.querySelector('.vq-parent-preview'))
    ghost.append(ink)
    const owner = type === 'inline' ? panel : document.body
    owner.append(ghost)
    ghosts.add(ghost)
    watcher.start()
    const departure = ghost.animate(frames, { duration: ms, fill: 'both' })
    if (type === 'touch') {
      const opacity = getComputedStyle(ink).opacity
      ink.animate([{ opacity }, { opacity, offset: .57 }, { opacity: 0 }],
        { duration: ms * .61, easing: 'linear', fill: 'both' })
      // Switch the cached corner only once, at the narrowest part of the retreat.
      ghost.animate([{ borderRadius: '34px' }, { borderRadius: '50%' }], {
        duration: ms * .49, easing: 'steps(1, end)', fill: 'forwards',
      })
    }
    const end = () => { ghost.remove(); ghosts.delete(ghost); if (!ghosts.size) watcher.disconnect() }
    departure.onfinish = departure.oncancel = end
    return ghost
  }
  return { leave, clear }
}
