import { bindPull } from '../../dom/point.js'
import { escape } from '../../core/markup.js'
interface Stepper {
  label: string
  min: number
  max: number
  value: number
  step?: number
  name?: string
  decrease?: string
  increase?: string
}

/** Use bindStepper from the basic controls entry to attach commit and boundary handling. */
export function stepperMarkup({label,min,max,value,step = 1,name,decrease,increase}: Stepper) {
  const action = (up: boolean, title: string) =>
    `<button type="button" data-action="${up ? 'up' : 'down'}" aria-label="${escape(title)}">
      <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="M4 12h16${up ? 'M12 4v16' : ''}"/></svg>
    </button>`
  return `<div class="vq-step" role="group" aria-label="${escape(label)}">
    ${action(false,decrease ?? '减少' + label)}
    <input type="number" min="${min}" max="${max}" value="${value}" step="${step}" required
      aria-label="${escape(label)}" ${name ? 'name="' + escape(name) + '"' : ''}>
    ${action(true,increase ?? '增加' + label)}
  </div>`
}

/** A tap commits on click. A held pointer commits on ticks, never on release. */
export function repeatButton(button: HTMLButtonElement, signal: AbortSignal, step: () => void, blocked: () => boolean) {
  let repeated = false
  const unavailable = () => blocked() || document.hidden || button.matches(':disabled,[aria-disabled=true]')
  const cancel = bindPull(button, start => {
    repeated = false
    if (unavailable()) return
    let running = true
    let timer = window.setTimeout(tick, 450)
    function tick() {
      if (!button.isConnected || unavailable()) return cancel()
      repeated = true
      step()
      if (unavailable()) return cancel()
      if (running) timer = window.setTimeout(tick, 100)
    }
    return {
      move(x, y) {
        const box = button.getBoundingClientRect()
        const left = start.clientX + x, top = start.clientY + y
        if (left < box.left || left > box.right || top < box.top || top > box.bottom) cancel()
      },
      end() {
        running = false
        clearTimeout(timer)
      },
    }
  }, signal)
  button.addEventListener('blur', event => {
    const next = event.relatedTarget
    if (!(next instanceof HTMLElement && next.tabIndex < 0 && next.contains(button))) cancel()
  }, { signal })
  button.addEventListener('click', event => {
    if (!repeated || !event.detail && !(event instanceof PointerEvent && event.pointerType)) return
    repeated = false
    event.preventDefault()
    event.stopImmediatePropagation()
  }, { capture: true, signal })
  return cancel
}
