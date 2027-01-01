import { afterControlReset } from './field-reset.js'
import { observeFieldsets } from './disabled.js'

/** Restore the original field on teardown. The browser owns its form value,
 * disabled state and reset. The custom trigger only renders that state. */
export function bindValue(
  field: HTMLInputElement | HTMLSelectElement, button: HTMLButtonElement,
  signal: AbortSignal, render: () => void,
) {
  const tab = field.getAttribute('tabindex')
  const hidden = field.getAttribute('aria-hidden')
  field.tabIndex = -1
  field.setAttribute('aria-hidden', 'true')
  function display() {
    if (signal.aborted) return
    // Siblings inherit the same fieldsets without setting an own disabled flag.
    button.disabled = field.parentElement === button.parentElement ? field.disabled : field.matches(':disabled')
    render()
  }
  for (const type of ['input', 'change', 'vq-sync']) field.addEventListener(type, display, { signal })
  field.addEventListener('focus', () => button.focus(), { signal })
  afterControlReset([field], signal, display)
  const observer = new MutationObserver(display)
  observer.observe(field, { subtree: true, childList: true, characterData: true,
    attributeFilter: ['disabled', 'hidden', 'selected', 'label', 'aria-label'] })
  observeFieldsets(field, observer)
  signal.addEventListener('abort', () => {
    observer.disconnect()
    if (tab === null) field.removeAttribute('tabindex')
    else field.setAttribute('tabindex', tab)
    if (hidden === null) field.removeAttribute('aria-hidden')
    else field.setAttribute('aria-hidden', hidden)
  }, { once: true })
  display()
  return (value: string) => {
    if (signal.aborted || field.value === value || field.matches(':disabled')) return
    field.value = value
    field.dispatchEvent(new Event('input', { bubbles: true }))
    field.dispatchEvent(new Event('change', { bubbles: true }))
  }
}
