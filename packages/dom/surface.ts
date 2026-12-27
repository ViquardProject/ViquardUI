import { softPixels, frostPixels } from '../tokens/budget.js'

// Reserve both tier variants for visible overlays. Repricing excludes the old
// rectangle. Hidden, detached and closed panels never hold a reservation.
const charges = new WeakMap<Element, {soft:number, frost:number}>()
function available(panel: HTMLElement) {
  let soft: number = softPixels, frost: number = frostPixels
  for (const node of panel.ownerDocument.querySelectorAll('[data-vq-pane]')) {
    const used = charges.get(node)
    if (!used || node === panel || node.closest('[hidden]') || !node.getClientRects().length) continue
    soft -= used.soft
    frost -= used.frost
  }
  return {soft, frost}
}

/** Price the expanded blur footprint at physical resolution, including three sigma on each edge. */
export function surface(panel: HTMLElement, width = panel.offsetWidth, height = panel.offsetHeight) {
  const {soft, frost} = available(panel)
  const scale = (devicePixelRatio || 1) ** 2
  // Each live column has its own reservation in available(). Only the cached
  // projection must be divided up front, since it may outlive a column.
  const cascade = panel.matches('.vq-nav-menu[data-fine]') &&
    (panel.classList.contains('vq-menu-column') || panel.querySelector('[data-branch]'))
  const pixels = (r: number) => (width + r * 6) * (height + r * 6) * scale
  const cost = pixels(6)
  panel.toggleAttribute('data-small', cost <= soft)
  panel.toggleAttribute('data-frost', cost <= frost)
  // Only entire backgrounds are eligible. A clipped strip would blur a
  // different part of the panel as the user scrolls it.
  const clear = pixels(10)
  panel.toggleAttribute('data-clear', clear <= frost)
  charges.set(panel,{soft:cost <= soft ? cost : 0,
    frost:clear <= frost ? clear : cost <= frost ? cost : 0})
  panel.dataset.vqPane = cascade ? '3' : '1'
}
