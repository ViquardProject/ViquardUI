// Keep the crop of the projected photo stable while a panel opens. Measure
// the current wrapping only on entry, edits and width changes, never on toggle.
function expandedHeight(stage: HTMLElement, single: boolean) {
  const probe = stage.cloneNode(true) as HTMLElement
  probe.removeAttribute('id')
  probe.inert = true
  probe.style.cssText = 'position:absolute;visibility:hidden;pointer-events:none'
  for (const row of probe.querySelectorAll('details')) row.open = true
  stage.after(probe)
  const height = (node: Element) => node.getBoundingClientRect().height
  let space = height(probe)
  if (single) {
    const bodies = [...probe.querySelectorAll('.vq-sf-reveal')].map(height)
    space -= bodies.reduce((sum, h) => sum + h, 0) - Math.max(0, ...bodies)
  }
  probe.remove()
  return Math.ceil(space)
}

export function reservePreview(id: string, stage: HTMLElement, frame: HTMLElement) {
  if (!['C02', 'C54', 'C60'].includes(id)) return
  let width = 0
  const measure = () => {
    width = stage.getBoundingClientRect().width
    frame.style.removeProperty('--lab-space')
    if (!width || stage.hasAttribute('data-example')) return
    const space = id === 'C02' ? stage.offsetHeight : expandedHeight(stage, id === 'C60')
    frame.style.setProperty('--lab-space', space + 'px')
  }
  const layout = new ResizeObserver(() => {
    if (stage.getBoundingClientRect().width !== width) measure()
  })
  const content = new MutationObserver(measure)
  measure()
  layout.observe(stage)
  content.observe(stage, { childList: true })
  return () => {
    layout.disconnect()
    content.disconnect()
  }
}
