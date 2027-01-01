// Scroll the whole rail, not the moving lens. Its local coordinates and
// glyph sheet stay aligned even when a keyboard selection reveals an end.
export function selectionRail(root: HTMLElement, signal: AbortSignal) {
  const rail = root.querySelector<HTMLElement>('.lab-selection-rail')!
  const control = rail.firstElementChild!
  const arrow = control.querySelector('.vq-page-edge')
  function reveal() {
    const active = control.querySelector('input:checked, [aria-current]')
    const target = active?.getBoundingClientRect()
    const frame = rail.getBoundingClientRect()
    const width = control.getBoundingClientRect().width
    const sides = arrow ? arrow.getBoundingClientRect().width * 2 : 0
    const overflow = width > frame.width
    const scroll = rail.scrollLeft
    rail.toggleAttribute('data-stacked', !!arrow && width + sides > frame.width)
    rail.toggleAttribute('data-scroll', overflow)
    if (overflow && target) {
      const offset = Math.min(0, target.left - frame.left) + Math.max(0, target.right - frame.right)
      if (offset) rail.scrollLeft = scroll + offset
    }
  }
  if (window.ResizeObserver) {
    const observer = new ResizeObserver(reveal)
    observer.observe(rail)
    observer.observe(control)
    signal.addEventListener('abort', () => observer.disconnect(), { once: true })
  } else window.addEventListener('resize', reveal, { signal })
  return reveal
}
