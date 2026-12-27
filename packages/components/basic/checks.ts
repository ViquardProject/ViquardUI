// reset 发生在原生值恢复之前，成功后也不发 change。表单归属可在挂载后改变。
export function afterReset(input: HTMLInputElement, signal: AbortSignal, sync: () => void, items = () => [input]) {
  input.getRootNode().addEventListener('reset', event => {
    const owns = () => items().some(input => input.form === event.target)
    if (!owns()) return
    const restore = () => {
      if (!event.defaultPrevented && !signal.aborted && owns()) sync()
    }
    // A scripted reset finishes before the next microtask. A native reset
    // button can run that checkpoint while the reset is still dispatching.
    queueMicrotask(() => {
      if (event.eventPhase === Event.NONE) restore()
      else setTimeout(restore, 0)
    })
  }, { capture: true, signal })
}

// Membership can change without remounting the form. Use the same set for
// the aggregate, the action and reset, including inherited fieldset state.
export function bindChecks(root: HTMLElement, signal: AbortSignal) {
  const all = root.querySelector<HTMLInputElement>('input[data-all]')
  if (!all) throw new Error('Missing group control')
  if (signal.aborted) return
  const choices = () => Array.from(root.querySelectorAll<HTMLInputElement>('input[data-choice]'))
  const available = (el: HTMLInputElement) => !el.closest(':disabled,[aria-disabled=true],[inert]')
  let locked = false, applying = false
  const sync = () => {
    const list = choices().filter(available)
    const count = list.filter(item => item.checked).length
    all.checked = count === list.length && count > 0
    all.indeterminate = count > 0 && count < list.length
    if (!list.length && !all.disabled) {
      locked = all.disabled = true
    } else if (list.length && locked) {
      locked = all.disabled = false
    }
  }
  root.addEventListener('click', event => {
    const item = event.target
    if (item instanceof HTMLInputElement && item.matches('[data-all],[data-choice]') &&
        !available(item)) event.preventDefault()
  }, { signal, capture: true })
  root.addEventListener('change', event => {
    if (applying) return
    if (event.target === all && available(all)) {
      applying = true
      const checked = all.checked
      for (const item of choices()) {
        if (signal.aborted || !root.contains(item) || !available(item) || item.checked === checked) continue
        item.checked = checked
        item.dispatchEvent(new Event('input', { bubbles: true }))
        item.dispatchEvent(new Event('change', { bubbles: true }))
      }
      applying = false
    }
    if (!signal.aborted) sync()
  }, { signal })
  afterReset(all, signal, sync, () => [all, ...choices()])
  const observer = new MutationObserver(sync)
  observer.observe(root, { childList:true, subtree:true, attributeFilter:['disabled','aria-disabled','inert','checked','data-choice'] })
  signal.addEventListener('abort', () => {
    observer.disconnect()
    if (locked) all.disabled = false
  }, { once:true })
  sync()
}
