import { softPixels, frostPixels } from '../tokens/budget.js'

// Reserve both tier variants for visible overlays. Repricing excludes the old
// rectangle. Hidden, detached and closed panels never hold a reservation.
const charges = new WeakMap<Element, {soft:number, frost:number}>()
export function available(panel?: HTMLElement) {
  let soft = Number(softPixels), frost = Number(frostPixels)
  for (const node of (panel?.ownerDocument ?? document).querySelectorAll('[data-vq-pane]')) {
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
  const pixels = (r: number, h = height) => (width + r * 6) * (h + r * 6) * scale
  const cost = pixels(6)
  panel.toggleAttribute('data-small', cost <= soft)
  panel.toggleAttribute('data-frost', cost <= frost)
  panel.toggleAttribute('data-clear', pixels(10) <= frost)
  // A 3× screen can still afford a shorter sampling strip. Include the blur halo.
  const normal = pixels(3, 24)
  const thin = pixels(2, 12)
  const rim = (name: string, limit: number) => {
    if (thin > limit) panel.removeAttribute(name)
    else panel.setAttribute(name, normal <= limit ? 'normal' : 'thin')
  }
  rim('data-rim', frost)
  rim('data-soft-rim', soft)
  const charge = (left:number) => cost <= left ? cost : normal <= left ? normal : thin <= left ? thin : 0
  charges.set(panel,{soft:charge(soft), frost:pixels(10) <= frost ? pixels(10) : charge(frost)})
  panel.dataset.vqPane = cascade ? '3' : '1'
}

/** A responsive overlay can return to normal flow without leaving the DOM. */
export function releaseSurface(panel:HTMLElement) {
  if (!charges.delete(panel)) return
  for (const name of ['vq-pane','small','frost','clear','rim','soft-rim']) panel.removeAttribute('data-' + name)
}
