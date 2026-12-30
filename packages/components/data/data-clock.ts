import { word } from '../shared/copy.js'
import { listen } from './data-events.js'

const padded = (value: number) => String(value).padStart(2, '0')

function bindPart(
  input: HTMLInputElement, value: number, signal: AbortSignal,
  activate: () => void, update: (next: number) => void, accept: () => void,
) {
  const max = Number(input.getAttribute('aria-valuemax'))
  function write(next: number, format = true) {
    value = next
    if (format) input.value = padded(next)
    input.removeAttribute('aria-invalid')
    input.setAttribute('aria-valuenow', String(next))
    update(next)
  }
  function step(amount: number) {
    write((value + amount + max + 1) % (max + 1))
    if (document.activeElement === input) input.select()
  }
  listen(signal, input, 'focus', () => { activate(); input.select() })
  listen(signal, input, 'click', () => input.select())
  listen(signal, input, 'input', () => {
    const next = Number(input.value)
    if (!/^\d{1,2}$/.test(input.value) || next > max) input.setAttribute('aria-invalid', 'true')
    else write(next, false)
  })
  listen(signal, input, 'blur', () => {
    if (!input.hasAttribute('aria-invalid')) input.value = padded(value)
  })
  listen(signal, input, 'keydown', event => {
    if (event.altKey || event.ctrlKey || event.metaKey || event.isComposing) return
    switch (event.key) {
      case 'ArrowUp': step(1); break
      case 'ArrowDown': step(-1); break
      case 'PageUp': step(10); break
      case 'PageDown': step(-10); break
      case 'Home': write(0); input.select(); break
      case 'End': write(max); input.select(); break
      case 'Enter': accept(); break
      default: return
    }
    event.preventDefault()
  })
  input.value = padded(value)
  input.setAttribute('aria-valuenow', String(value))
  return step
}

/** 时分只修改日历草稿，保留秒和小数。键盘和触控共享同一个选中的单位。 */
export function bindClock(
  panel: HTMLDialogElement, time: string, label: string, signal: AbortSignal,
  change: (time: string) => void, accept: () => void,
) {
  const template = panel.querySelector<HTMLTemplateElement>('template[data-clock]')
  if (!template) return
  const clock = template.content.firstElementChild?.cloneNode(true)
  if (!(clock instanceof HTMLElement)) return
  const controls = Array.from(clock.querySelectorAll('input'))
  const minus = clock.querySelector<HTMLButtonElement>('button[data-decrease]')
  const plus = clock.querySelector<HTMLButtonElement>('button[data-increase]')
  const caption = clock.querySelector('[data-time-label]')
  if (!minus || !plus || !caption || controls.length !== 2) return
  // The calendar may reopen on the same anchor during its closing animation.
  panel.querySelector('template[data-clock] + .vq-clock')?.remove()
  template.after(clock)
  controls.forEach((input, i) => {
    input.setAttribute('aria-label', word(panel, i ? 'minute' : 'hour', {}, input.getAttribute('aria-label') || ''))
  })
  caption.textContent = label
  const values = time.split(':')
  let active = 1
  const activate = (index: number) => {
    active = index
    controls.forEach((part, i) => part.toggleAttribute('data-active', i === active))
    const unit = controls[active]!.getAttribute('aria-label') || ''
    minus.setAttribute('aria-label', word(panel, 'decreaseUnit', { unit }, '− {unit}'))
    plus.setAttribute('aria-label', word(panel, 'increaseUnit', { unit }, '+ {unit}'))
  }
  const describe = () => {
    const invalid = clock.querySelector('[aria-invalid=true]')
    const next = invalid ? invalid.getAttribute('aria-label') + ' 0–' + invalid.getAttribute('aria-valuemax') : label
    if (caption.textContent !== next) caption.textContent = next
  }
  const steps = controls.map((input, index) => {
    const update = (next: number) => {
      values[index] = padded(next)
      change(values.join(':'))
      describe()
    }
    return bindPart(input, Number(values[index]), signal, () => activate(index), update, accept)
  })
  listen(signal, clock, 'input', describe)
  activate(active)
  listen(signal, minus, 'click', () => steps[active]!(-1))
  listen(signal, plus, 'click', () => steps[active]!(1))
}

/** The time-only editor owns a draft without allocating a date grid. */
export function timePicker(panel: HTMLDialogElement, initial: string, isStart: boolean, signal: AbortSignal, apply: () => void) {
  let value = initial || '00:00'
  const preview = panel.querySelector<HTMLElement>('[data-preview]')!
  const label = word(panel, isStart ? 'startTime' : 'endTime')
  preview.textContent = value
  bindClock(panel, value, label, signal, next => {
    value = next
    preview.textContent = value
  }, apply)
  return {
    value: () => value,
    focus() {
      if (!panel.hasAttribute('data-touch')) panel.querySelector('input')?.focus({ preventScroll: true })
    },
  }
}
