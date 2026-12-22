import { bindSelect } from './data-picker.js'
import { attach } from '../shared/field-control.js'

/** A compact trigger for the shared single-select picker. The native select owns the form value. */
export function bindSelectField(field: HTMLSelectElement, id: string, signal: AbortSignal) {
  if (signal.aborted || field.multiple || field.size > 1 || field.classList.contains('vq-form-value')) return
  const { button, panel } = attach(field,id,signal,'select')
  button.id = id + '-trigger'
  button.innerHTML = '<span></span><svg aria-hidden="true" viewBox="0 0 16 16" width="14" height="14" fill="none"' +
    ' stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="m3 6 5 5 5-5"/></svg>'
  bindSelect(field,button,panel,signal)
}
