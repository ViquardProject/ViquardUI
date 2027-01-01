import { requestFrame } from '../../dom/scheduler.js'

/** Native reset buttons may run microtasks between event listeners, before
 * cancellation or the browser's default action. A scripted reset has normally
 * finished dispatch by then and can update the view in the same turn.
 * For native activation, reconcile before paint even if timers are delayed. */
export function afterResetEvent(event: Event, signal: AbortSignal, restore: () => void) {
  const apply = () => {
    if (!signal.aborted && !event.defaultPrevented) restore()
  }
  queueMicrotask(() => event.eventPhase ? requestFrame(apply) : apply())
}

export function afterFormReset(form: HTMLFormElement | null, signal: AbortSignal, restore: () => void) {
  form?.addEventListener('reset', event => afterResetEvent(event, signal, restore), {signal})
}

/** A control can move between forms or be reassociated through its form attribute.
 * Stop any drag before the native reset, then recheck ownership after dispatch. */
export function afterControlReset(
  fields: (HTMLInputElement | HTMLSelectElement)[], signal: AbortSignal,
  restore: (form: EventTarget | null) => void, cancel?: () => void,
) {
  const first = fields[0]
  if (!first) return
  first.getRootNode().addEventListener('reset', event => {
    const owns = () => fields.some(field => field.form === event.target)
    if (!owns()) return
    if (cancel) cancel()
    afterResetEvent(event, signal, () => {
      if (owns()) restore(event.target)
    })
  }, {capture: true, signal})
}
