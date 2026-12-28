import { surface } from '../../dom/surface.js'
import { word } from '../shared/copy.js'
import { layoutMotion } from '../../dom/transitions.js'
import { motionAllowed, watchMotion } from '../../dom/preferences.js'
import { motion } from '../../tokens/index.js'
import { bindDivider } from './data-drag.js'
import { listen } from './data-events.js'

interface Collapsible {
  region: HTMLElement
  handle: HTMLElement
  pane: HTMLElement
  toggle: HTMLButtonElement
  drawer: HTMLDialogElement
  initial: number
}

/** Keep the actual contents in one place, including their current selection. */
function drawPanel(parts: Collapsible, signal: AbortSignal) {
  const { region, pane, handle, toggle, drawer } = parts
  const content = region.lastElementChild as HTMLElement
  const animate = layoutMotion(content, signal)
  let sliding: Animation | undefined
  function show(collapsed: boolean, compact: boolean, motionEnabled: boolean) {
    if (collapsed && (pane.contains(document.activeElement) || document.activeElement === handle)) {
      toggle.focus({preventScroll:true})
    }
    const hiding = collapsed && !compact
    const moving = motionEnabled && motionAllowed() && !compact && !!pane.animate &&
      (hiding ? !pane.hidden : pane.inert)
    const start = moving && sliding ? pose(pane) : undefined
    const change = () => {
      pane.inert = hiding
      pane.hidden = hiding && !moving
      handle.hidden = collapsed
      region.toggleAttribute('data-folded', collapsed)
      toggle.setAttribute('aria-expanded', String(!collapsed || drawer.open))
      toggle.textContent = word(toggle,collapsed ? 'expandDirectory' : 'collapseDirectory',{},toggle.textContent ?? '')
    }
    sliding?.cancel()
    sliding = undefined
    if (motionEnabled && !compact) animate(change)
    else change()
    if (!moving) return
    const animation = sliding = fold(pane, hiding, start)
    const finish = () => {
      if (sliding !== animation) return
      pane.hidden = hiding
      sliding = undefined
    }
    void animation.finished.then(finish,finish)
  }
  signal.addEventListener('abort', () => {
    sliding?.cancel()
    sliding = undefined
    pane.inert = false
  }, {once:true})
  return show
}

function pose(pane: HTMLElement) {
  const { transform, clipPath, opacity } = getComputedStyle(pane)
  return { transform, clipPath, opacity }
}

// Reuse the same node through both directions. Remove it from the focus
// order at once, but keep painting up to the advancing edge of the reader.
function fold(pane: HTMLElement, closing: boolean, start?: Keyframe) {
  const rtl = getComputedStyle(pane).direction === 'rtl'
  const shown = { transform:'translateX(0%)', clipPath:'inset(0% 0% 0% 0% round 15px)', opacity:1 }
  const hidden = {
    transform: rtl ? 'translateX(25%)' : 'translateX(-25%)',
    clipPath: rtl ? 'inset(0% 25% 0% 75% round 15px)' : 'inset(0% 75% 0% 25% round 15px)',
    opacity:0
  }
  const animation = pane.animate([start ?? (closing ? shown : hidden), closing ? hidden : shown],
    {duration:motion.morph.ms, easing:'cubic-bezier(.2,.76,.27,1)', fill:'backwards'})
  watchMotion(animation)
  return animation
}

function slide(panel: HTMLElement) {
  if (!motionAllowed() || !panel.animate) return
  const direction = getComputedStyle(panel).direction === 'rtl' ? 1 : -1
  const animation = panel.animate([
    { transform:'translateX(' + direction * 20 + 'px)', opacity:.4 },
    { transform:'none', opacity:1 },
  ], { duration:motion.morph.ms, easing:'cubic-bezier(.2,.76,.27,1)' })
  watchMotion(animation)
  return animation
}

function modalPane({drawer, toggle, pane}: Collapsible, signal: AbortSignal) {
  let entering: Animation | undefined
  function close() {
    entering?.cancel()
    if (drawer.open) drawer.close()
    toggle.setAttribute('aria-expanded','false')
  }
  function open() {
    drawer.showModal()
    surface(drawer)
    toggle.setAttribute('aria-expanded','true')
    entering = slide(drawer)
    const active = pane.querySelector<HTMLElement>('[aria-current]') ?? pane.querySelector('button:not(:disabled)')
    active?.focus({preventScroll:true})
  }
  listen(signal, drawer, 'close', () => {
    if (drawer.open || !drawer.contains(pane)) return
    toggle.setAttribute('aria-expanded','false')
    toggle.focus({preventScroll:true})
  })
  listen(signal, drawer, 'click', event => {
    if (event.target === drawer || event.target instanceof Element && event.target.closest('button')) close()
  })
  signal.addEventListener('abort', close, {once:true})
  return {open, close}
}

/** A divider never shrinks to zero. Folding and compact navigation are
 * separate modes, so a temporary drawer does not erase the user's choice. */
export function bindCollapsible(parts: Collapsible, signal: AbortSignal) {
  const { region, handle, pane, drawer, toggle, initial } = parts
  let folded = false, compact = false, share = initial
  let width = 0
  const paint = drawPanel(parts, signal)
  const modal = modalPane(parts, signal)
  const set = bindDivider({region, handle, initial, min:25, max:75, apply(value) {
    share = value
    region.style.setProperty('--vq-share', value + '%')
  }},signal)
  function fit() {
    if (signal.aborted || !region.clientWidth) return
    const minimum = Math.max(345,Math.ceil(parseFloat(getComputedStyle(region).fontSize)*24))
    const next = region.clientWidth < minimum + (compact ? 16 : 0)
    if (width !== region.clientWidth || next !== compact) set(share)
    width = region.clientWidth
    if (next === compact) return
    compact = next
    const active = document.activeElement
    if (compact) {
      if (pane.contains(active)) toggle.focus({preventScroll:true})
      drawer.append(pane)
      toggle.setAttribute('aria-haspopup','dialog')
    } else {
      modal.close()
      region.prepend(pane)
      toggle.removeAttribute('aria-haspopup')
    }
    paint(compact || folded, compact, false)
    if (!compact && !folded && active instanceof HTMLElement && pane.contains(active)) active.focus({preventScroll:true})
  }
  function collapse(value: boolean) {
    if (signal.aborted || compact) return
    set(share)
    folded = value
    paint(folded, compact, true)
  }
  listen(signal, toggle, 'click', () => compact ? modal.open() : collapse(!folded))
  listen(signal, window, 'resize', fit)
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(fit)
  observer?.observe(region)
  signal.addEventListener('abort', () => {
    observer?.disconnect()
    region.prepend(pane)
    pane.hidden = handle.hidden = false
    region.removeAttribute('data-folded')
    toggle.removeAttribute('aria-haspopup')
  }, {once:true})
  paint(false,false,false)
  fit()
  return { collapse, set }
}
