import { layoutMotion } from '../../dom/transitions.js'
import { listen } from './data-events.js'

export interface RecoveryView {
  bar: HTMLElement
  status: HTMLElement
  action: HTMLButtonElement
  fallback: HTMLElement
}

/** One persistent banner for an operation. Commands such as retry, undo
 * or reauthorize are supplied by the host, never created from error text. */
export function bindRecovery(view: RecoveryView, signal: AbortSignal) {
  const { bar, status, action, fallback } = view
  const move = layoutMotion(bar, signal)
  let command: (() => void) | undefined
  listen(signal, action, 'click', () => {
    if (!action.hidden && action.getAttribute('aria-disabled') !== 'true') command?.()
  })
  return (message: string, next?: { label: string, run: () => void }) => {
    if (signal.aborted) return
    if (!next && document.activeElement === action) fallback.focus({ preventScroll: true })
    command = next?.run
    move(() => {
      bar.hidden = !message
      if (status.textContent !== message) status.textContent = message
      action.hidden = !next
      if (next) action.textContent = next.label
    })
  }
}
