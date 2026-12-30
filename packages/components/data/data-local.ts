import { orderedLocalTimes } from '../../core/data.js'
import { listen } from './data-events.js'

export function localKind(field: HTMLInputElement) {
  const kind = field.dataset.local || field.type
  return kind === 'date' || kind === 'time' ? kind : 'datetime'
}

// Only the comparison gets a common reference date or midnight. Neither is
// stored in the field, the preview, or the submitted value.
export function orderedValues(field: HTMLInputElement, start: string, end: string) {
  const kind = localKind(field)
  const full = (value: string) => kind === 'time' ? '2000-01-01T' + value
    : kind === 'date' ? value + 'T00:00' : value.replace(' ', 'T')
  return orderedLocalTimes(full(start), full(end))
}

function parseDate(source: string) {
  const date = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/.exec(source)
  return date ? date.slice(1).map(value => value.padStart(2,'0')).join('-') : ''
}

function parseTime(source: string, step: string) {
  const clock = /^(\d{1,2})[:：](\d\d(?::\d\d(?:\.\d{1,3})?)?)$/.exec(source)
  if (!clock) return ''
  const value = clock[1]!.padStart(2, '0') + ':' + clock[2]
  return value.length === 5 || step === 'any' || (step === '1' && value.length === 8) ? value : ''
}

/** Accept both pasted ISO and the visible, space-separated local format. */
export function localValue(field: HTMLInputElement, source = field.value): string {
  if (!field.hasAttribute('data-local')) return source
  const kind = localKind(field)
  const parts = source.trim().split(/[tT]|\s+/)
  if (parts.length !== (kind === 'datetime' ? 2 : 1)) return ''
  const date = kind === 'time' ? '' : parseDate(parts[0]!)
  const time = kind === 'date' ? '' : parseTime(parts[parts.length - 1]!, field.step)
  const value = kind === 'datetime' ? date + 'T' + time : date || time
  return value && orderedValues(field, value, value) ? value : ''
}

export function withinBounds(field: HTMLInputElement, value: string) {
  const min = field.dataset.min || field.min
  const max = field.dataset.max || field.max
  return (!min || orderedValues(field, min, value)) && (!max || orderedValues(field, value, max))
}

export function displayValue(field: HTMLInputElement, value: string) {
  return field.hasAttribute('data-local') ? value.replace(/[tT]/g, ' ') : value
}

export function bindLocalEditor(field: HTMLInputElement, signal: AbortSignal) {
  // Keep a single text plane for the caret, assistive technology and display.
  // Replacing the ISO separator preserves the selection and incomplete edits.
  const edit = () => {
    if (!/[tT]/.test(field.value)) return
    const { selectionStart, selectionEnd } = field
    field.value = displayValue(field, field.value)
    if (selectionStart !== null && selectionEnd !== null) field.setSelectionRange(selectionStart, selectionEnd)
  }
  const normalize = () => {
    const next = displayValue(field, localValue(field) || field.value)
    if (field.value !== next) field.value = next
  }
  listen(signal, field, 'input', edit)
  listen(signal, field, 'focus', edit)
  listen(signal, field, 'blur', normalize)
  field.form?.addEventListener('formdata', event => {
    if (field.name && !field.matches(':disabled') && event.formData.getAll(field.name).length === 1) {
      event.formData.set(field.name, localValue(field))
    }
  }, { signal })
  signal.addEventListener('abort', normalize, { once: true })
  field.defaultValue = displayValue(field, field.defaultValue)
  normalize()
  return normalize
}
