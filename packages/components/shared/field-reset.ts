/** Native reset buttons may run microtasks between event listeners, before
 * cancellation or the browser's default action. A scripted reset has normally
 * finished dispatch by then and can update the view in the same turn. */
export function afterResetEvent(event: Event, signal: AbortSignal, restore: () => void) {
  const apply = () => {
    if (!signal.aborted && !event.defaultPrevented) restore()
  }
  queueMicrotask(() => {
    if (event.eventPhase === Event.NONE) apply()
    else setTimeout(apply, 0)
  })
}

export function afterFormReset(form: HTMLFormElement | null, signal: AbortSignal, restore: () => void) {
  form?.addEventListener('reset', event => afterResetEvent(event, signal, restore), {signal})
}
