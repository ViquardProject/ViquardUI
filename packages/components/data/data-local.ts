import { orderedLocalTimes } from '../../core/data.js'
import { listen } from './data-events.js'

/** 文本输入允许空格、斜线和全角冒号。序列化始终使用本地 ISO 格式，不做时区转换。 */
export function localValue(field: HTMLInputElement): string {
  if (!field.hasAttribute('data-local')) return field.value
  const parts = /^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:[tT]|\s+)(\d{1,2})[:：](\d\d.*)$/.exec(field.value.trim())
  if (!parts) return ''
  const [, year, month, day, hour, rest] = parts.map(part => part.padStart(2, '0'))
  const value = `${year}-${month}-${day}T${hour}:${rest}`
  if (!orderedLocalTimes(value, value)) return ''
  return value.length === 16 || field.step === 'any' || (field.step === '1' && value.length === 19) ? value : ''
}

export function withinBounds(field: HTMLInputElement, value: string) {
  const min = field.dataset.min || field.min
  const max = field.dataset.max || field.max
  return (!min || orderedLocalTimes(min, value)) && (!max || orderedLocalTimes(value, max))
}

export function bindLocalEditor(field: HTMLInputElement, signal: AbortSignal) {
  const readout = field.parentElement?.querySelector('span[aria-hidden=true]')
  const display = () => {
    if (readout) readout.textContent = localValue(field).replace('T', ' ')
  }
  const normalize = () => {
    const value = localValue(field)
    if (value) field.value = value
    display()
  }
  listen(signal, field, 'input', display)
  listen(signal, field, 'blur', normalize)
  listen(signal, field, 'focus', () => {
    if (!field.value.includes('T')) return
    field.value = field.value.replace('T', ' ')
    field.select()
  })
  field.form?.addEventListener('formdata', event => {
    const value = localValue(field)
    if (field.name && !field.matches(':disabled') && event.formData.getAll(field.name).length === 1) {
      event.formData.set(field.name, value)
    }
  }, { signal })
  signal.addEventListener('abort', normalize, { once: true })
  display()
  return display
}
