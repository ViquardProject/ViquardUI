export function keyTarget(items: HTMLElement[], index: number, key: string, vertical = true, step = 1) {
  if (key === 'Home') return items[0]
  if (key === 'End') return items.at(-1)
  if (key === (vertical ? 'ArrowDown' : 'ArrowRight')) return items[(index + step + items.length) % items.length]
  if (key === (vertical ? 'ArrowUp' : 'ArrowLeft')) return items[(index - step + items.length) % items.length]
  return undefined
}

// Native radio arrows can stop at the end of the group on macOS.
export function arrowFocus(group: HTMLElement, signal: AbortSignal, items: () => HTMLElement[],
  vertical = false) {
  group.addEventListener('keydown', event => {
    if (event.defaultPrevented || event.altKey || event.metaKey || event.ctrlKey || event.isComposing) return
    const list = items()
    const index = list.indexOf(event.target as HTMLElement)
    if (index < 0) return
    const step = !vertical && getComputedStyle(group).direction === 'rtl' ? -1 : 1
    const target = keyTarget(list, index, event.key, vertical, step)
    if (!target) return
    event.preventDefault()
    target.focus()
    if ('checked' in target && !target.checked) target.click()
  }, {signal})
}
