import { flipGroup } from '../../dom/morph.js'
import { motionAllowed, watchMotion } from '../../dom/preferences.js'
import { cancelFrame, requestFrame } from '../../dom/scheduler.js'
import { seatCurve } from '../../tokens/timing.js'
import { afterFormReset } from '../shared/field-reset.js'
import { watchDisabled } from '../shared/disabled.js'
import { listen } from './data-events.js'
import { bindLocalEditor, displayValue, localValue, orderedValues, withinBounds } from './data-local.js'

/** Use native sizing where enabled. A field with fixed sizing also needs
 * to fit on width changes, before the user focuses or edits its text. */
export function bindAutoSize(field: HTMLTextAreaElement, signal: AbortSignal) {
  if (CSS.supports('field-sizing', 'content') && getComputedStyle(field).getPropertyValue('field-sizing') === 'content') return
  const original = field.style.height
  let width = 0, frame = 0
  function fit() {
    if (signal.aborted || !field.clientWidth) return
    width = field.clientWidth
    const scroll = field.scrollTop
    const border = field.offsetHeight - field.clientHeight
    field.style.height = 'auto'
    field.style.height = field.scrollHeight + border + 'px'
    field.scrollTop = scroll
  }
  listen(signal, field, 'input', fit)
  afterFormReset(field.form, signal, fit)
  // Measuring and writing the observed box in the same delivery can
  // trigger a ResizeObserver loop when the column count changes.
  const size = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => {
    if (frame || !field.clientWidth || width === field.clientWidth) return
    frame = requestFrame(() => {
      frame = 0
      if (width !== field.clientWidth) fit()
    })
  })
  size?.observe(field)
  const style = new MutationObserver(fit)
  style.observe(field, { attributeFilter: ['class', 'rows'] })
  signal.addEventListener('abort', () => {
    cancelFrame(frame)
    size?.disconnect()
    style.disconnect()
    field.style.height = original
  }, { once: true })
  fit()
}

export function bindPassword(input: HTMLInputElement, button: HTMLButtonElement, signal: AbortSignal): void {
  // Preserve the range before the browser moves focus to the eye button.
  // Keyboard activation keeps its native button focus.
  listen(signal, button, 'pointerdown', event => {
    if (event.isPrimary && !event.button && document.activeElement === input) event.preventDefault()
  })
  function setVisible(visible: boolean): void {
    input.type = visible ? 'text' : 'password'
    button.setAttribute('aria-pressed', String(visible))
  }
  listen(signal, button, 'click', () => {
    if (input.disabled) return
    const start = input.selectionStart
    const end = input.selectionEnd
    const direction = input.selectionDirection
    setVisible(input.type === 'password')
    // Chromium rebuilds its internal edit control on type change. Finish
    // that one-time layout before restoring the selection.
    void input.offsetWidth
    input.setSelectionRange(start, end, direction || 'none')
  })
  signal.addEventListener('abort', () => setVisible(false), { once: true })
}

interface LocalRange {
  start: HTMLInputElement
  end?: HTMLInputElement
  form: HTMLFormElement
  status: HTMLElement
  messages: { saved: string, invalid: string, cancelled: string, dirty: string, format?: string, outside?: string }
}

export function bindLocalRange(fields: LocalRange, signal: AbortSignal): void {
  if (signal.aborted) return
  const { start, end, form, status, messages } = fields
  const local = (end ? [start, end] : [start]).filter(field => field.hasAttribute('data-local'))
  const normalize = local.map(field => {
    // Keep the browser's constraint API, but render validation in the host.
    listen(signal, field, 'invalid', event => {
      event.preventDefault()
      report(field.validationMessage || messages.invalid, field)
    })
    signal.addEventListener('abort', () => field.setCustomValidity(''), { once: true })
    return bindLocalEditor(field, signal)
  })
  function report(message: string, invalid?: HTMLInputElement): void {
    status.textContent = message
    start.setAttribute('aria-invalid', String(invalid === start))
    end?.setAttribute('aria-invalid', String(invalid === end))
  }
  function validate() {
    const a = localValue(start), b = end ? localValue(end) : ''
    const reversed = !!(end && a && b && !orderedValues(start, a, b))
    let first: HTMLInputElement | undefined
    for (const field of local) {
      const value = field === start ? a : b
      const error = !value ? messages.format ?? messages.invalid
        : !withinBounds(field, value) ? messages.outside ?? messages.invalid
        : field === end && reversed ? messages.invalid : ''
      field.setCustomValidity(error)
      if (error && !first) first = field
    }
    return { a, b, first, reversed }
  }
  validate()
  listen(signal, form, 'input', () => { validate(); report(messages.dirty) })
  afterFormReset(form, signal, () => {
    for (const sync of normalize) sync()
    validate()
    report(messages.cancelled)
  })
  listen(signal, form, 'submit', event => {
    event.preventDefault()
    const { a, b, first, reversed } = validate()
    if (first) {
      report(first.validationMessage || messages.invalid, first)
      first.focus()
      return
    }
    if (!form.reportValidity()) return
    if (end && reversed) {
      report(messages.invalid, end)
      end.focus()
      return
    }
    for (const sync of normalize) sync()
    start.defaultValue = displayValue(start, a)
    if (end) end.defaultValue = displayValue(end, b)
    report(messages.saved)
  })
}

interface FileSelection {
  zone: HTMLElement
  input: HTMLInputElement
  accept: (file: File) => string | undefined
  accepted: (file: File) => void
  rejected: (message: string) => void
  multiple: string
}

export function bindFileSelection(config: FileSelection, signal: AbortSignal): void {
  const { input, zone } = config
  function choose(files: FileList | null): void {
    if (input.matches(':disabled') || !files || !files.length) return
    const file = files.item(0)
    if (!file || files.length !== 1) return config.rejected(config.multiple)
    const error = config.accept(file)
    if (error) config.rejected(error)
    else config.accepted(file)
  }
  function leave(): void {
    zone.removeAttribute('data-over')
  }
  listen(signal, input, 'change', () => {
    choose(input.files)
    input.value = ''
  })
  listen(signal, zone, 'dragover', event => {
    event.preventDefault()
    zone.toggleAttribute('data-over', !input.matches(':disabled'))
  })
  listen(signal, zone, 'dragleave', event => {
    if (!(event.relatedTarget instanceof Node && zone.contains(event.relatedTarget))) leave()
  })
  listen(signal, zone, 'drop', event => {
    event.preventDefault()
    leave()
    choose(event.dataTransfer?.files || null)
  })
  watchDisabled(input, signal, () => { if (input.matches(':disabled')) leave() })
  signal.addEventListener('abort', leave, { once: true })
}
