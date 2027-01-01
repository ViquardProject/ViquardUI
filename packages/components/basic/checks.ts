import { observeFieldsets } from '../shared/disabled.js'
import { afterControlReset } from '../shared/field-reset.js'
import { pickRadio } from './swap.js'

const choice = 'input[data-choice]'

// Take a snapshot for one action, but never write through a stale reference.
// A host input/change handler may move, disable or unmount the next member.
function toggle(root: HTMLElement, all: HTMLInputElement, signal: AbortSignal) {
  const { checked, form } = all
  const active = () => !signal.aborted && root.contains(all) && all.form === form && !all.matches(':disabled')
  for (const item of root.querySelectorAll<HTMLInputElement>(choice)) {
    if (!active()) break
    if (!root.contains(item) || item.form !== form || !item.matches(choice) ||
      item.matches(':disabled') || item.checked === checked) continue
    item.checked = checked
    item.dispatchEvent(new Event('input', { bubbles: true }))
    if (!signal.aborted && root.contains(item) && item.form === form) {
      item.dispatchEvent(new Event('change', { bubbles: true }))
    }
  }
}

export function bindChecks(root: HTMLElement, signal: AbortSignal) {
  if (signal.aborted) return
  const all = root.querySelector<HTMLInputElement>('input[data-all]')
  if (!all) throw new Error('Missing group control')
  let disabledByGroup = false
  let applying = false
  let pendingClick = 0
  const sync = () => {
    if (applying || pendingClick || signal.aborted || !root.contains(all)) return
    let count = 0, checked = 0
    for (const item of root.querySelectorAll<HTMLInputElement>(choice)) {
      if (item.form !== all.form || item.matches(':disabled')) continue
      count++
      if (item.checked) checked++
    }
    // Restore only the state owned by this group, preserving an explicit host lock.
    if (!count && !all.disabled) all.disabled = disabledByGroup = true
    if (count && disabledByGroup) all.disabled = disabledByGroup = false
    all.checked = count > 0 && checked === count
    all.indeterminate = checked > 0 && checked < count
  }
  pickRadio(root, signal)
  // A mutation observer can run between the browser's click, input and
  // change listeners. Keep the user's choice until change commits it.
  // If a host cancels the click, reconcile after native rollback instead.
  function settle() {
    clearTimeout(pendingClick)
    pendingClick = 0
    sync()
  }
  root.addEventListener('click', event => {
    if (event.target === all && !pendingClick) pendingClick = window.setTimeout(settle, 0)
  }, { capture: true, signal })
  root.addEventListener('change', event => {
    if (applying) return
    if (event.target !== all) {
      if (event.target instanceof HTMLInputElement && event.target.matches(choice)) sync()
      return
    }
    applying = true
    try { toggle(root, all, signal) }
    finally { applying = false; settle() }
  }, { capture: true, signal })
  const observer = new MutationObserver(sync)
  observer.observe(root, { childList: true, subtree: true, attributeFilter: ['data-choice', 'disabled', 'form', 'checked'] })
  if (root.parentElement) observeFieldsets(root.parentElement, observer)
  signal.addEventListener('abort', () => {
    clearTimeout(pendingClick)
    observer.disconnect()
    if (disabledByGroup) all.disabled = false
  }, { once: true })
  afterControlReset([all], signal, sync)
  sync()
}
