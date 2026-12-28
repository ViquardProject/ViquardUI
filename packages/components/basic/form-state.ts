import { afterResetEvent } from '../shared/field-reset.js'

// reset 发生在原生值恢复之前，成功后也不发 change。表单归属可在挂载后改变。
export function afterReset(inputs: HTMLInputElement[], signal: AbortSignal, sync: () => void) {
  inputs[0]?.getRootNode().addEventListener('reset', event => {
    const owns = () => inputs.some(input => input.form === event.target)
    if (!owns()) return
    afterResetEvent(event, signal, () => { if (owns()) sync() })
  }, { capture: true, signal })
}

// Controls may become unavailable through a fieldset as well as their own attributes.
export function watchState(inputs: HTMLInputElement[], signal: AbortSignal, sync: () => void) {
  const changes = new MutationObserver(sync)
  for (const input of inputs) {
    changes.observe(input, { attributeFilter: ['min', 'max', 'step', 'readonly', 'disabled'] })
    for (let parent = input.parentElement; parent; parent = parent.parentElement) {
      if (parent instanceof HTMLFieldSetElement) changes.observe(parent, { attributeFilter: ['disabled'] })
    }
  }
  signal.addEventListener('abort', () => changes.disconnect(), { once: true })
}
