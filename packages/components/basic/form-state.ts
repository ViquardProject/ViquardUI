import { observeFieldsets } from '../shared/disabled.js'

// Controls may become unavailable through a fieldset as well as their own attributes.
export function watchState(inputs: HTMLInputElement[], signal: AbortSignal, sync: () => void) {
  const changes = new MutationObserver(sync)
  for (const input of inputs) {
    changes.observe(input, { attributeFilter: ['min', 'max', 'step', 'readonly', 'disabled'] })
    observeFieldsets(input, changes)
  }
  signal.addEventListener('abort', () => changes.disconnect(), { once: true })
}
