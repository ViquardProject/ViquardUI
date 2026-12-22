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
