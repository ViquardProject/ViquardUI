/** A fieldset changes the effective state without mutating the control.
 * Observe only the owners. Let :disabled handle nested fieldsets and legends. */
export function observeFieldsets(field: HTMLElement, observer: MutationObserver) {
  for (let node = field.closest('fieldset'); node; node = node.parentElement?.closest('fieldset') ?? null) {
    observer.observe(node, { attributeFilter: ['disabled'] })
  }
}

export function watchDisabled(field: HTMLElement, signal: AbortSignal, update: () => void) {
  if (signal.aborted) return
  const observer = new MutationObserver(update)
  observer.observe(field, { attributeFilter: ['disabled'] })
  observeFieldsets(field, observer)
  signal.addEventListener('abort', () => observer.disconnect(), { once: true })
}
