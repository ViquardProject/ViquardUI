import { contrastRatio, onAccent } from '../shared/color.js'
import { afterFormReset } from '../shared/field-reset.js'

export interface ContrastPair {
  text: HTMLInputElement
  background: HTMLInputElement
  swap: HTMLButtonElement
  match: HTMLButtonElement
  sample: HTMLElement
  report: (ratio: number) => void
}

/** Compare the unrounded ratio. Leave the choice of compliance level and wording to the host. */
export function bindContrast({text,background,swap,match,sample,report}: ContrastPair, signal: AbortSignal) {
  if (signal.aborted) return
  const fields = [text, background]
  function paint() {
    if (signal.aborted) return
    swap.disabled = fields.some(el => el.matches(':disabled'))
    match.disabled = text.matches(':disabled')
    sample.style.color = text.value
    sample.style.backgroundColor = background.value
    report(contrastRatio(text.value, background.value))
  }
  function commit(foreground: string, paper: string) {
    const changed = fields.filter((el,i) => el.value !== (i ? paper : foreground))
    text.value = foreground
    background.value = paper
    for (const field of changed) {
      field.dispatchEvent(new Event('input', {bubbles:true}))
      field.dispatchEvent(new Event('change', {bubbles:true}))
    }
  }
  swap.addEventListener('click', () => commit(background.value, text.value), {signal})
  match.addEventListener('click', () => commit(onAccent(background.value), background.value), {signal})
  const observer = new MutationObserver(paint)
  for (const field of fields) {
    for (const type of ['input','change','vq-sync']) field.addEventListener(type, paint, {signal})
    for (const node of [field,field.closest('fieldset')]) {
      if (node) observer.observe(node,{attributeFilter:['disabled']})
    }
  }
  for (const form of new Set(fields.map(field => field.form))) {
    afterFormReset(form,signal,paint)
  }
  signal.addEventListener('abort', () => observer.disconnect(), {once:true})
  paint()
}
