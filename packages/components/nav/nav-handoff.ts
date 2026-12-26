import { menuMotion } from './nav-menu.js'
import { bindMenu } from './nav-menu-directory.js'
import { anchor } from './nav-popup.js'

export interface LayerSource {
  readonly trigger: HTMLElement
  readonly rect?: DOMRectReadOnly
  readonly fallback?: HTMLElement
}

/** Resolve the return chain at close time. An action may remove its source. */
export function returnTarget(source: LayerSource) {
  const { trigger, fallback } = source
  const group = trigger.closest('[role=group],[role=toolbar]') ?? trigger.parentElement
  const buttons = Array.from(group?.querySelectorAll<HTMLElement>('button,a[href]') ?? [])
  const order = new Map(buttons.map((el,i) => [el,i]))
  const index = buttons.indexOf(trigger)
  buttons.sort((a,b) => Math.abs(order.get(a)!-index) - Math.abs(order.get(b)!-index))
  return () => {
    for (const candidate of [trigger, ...buttons, fallback]) {
      if (!candidate?.isConnected || candidate.closest('[hidden],[inert],:disabled,[aria-disabled=true]')) continue
      if (candidate !== document.activeElement) candidate.focus({preventScroll:true})
      if (document.activeElement === candidate) return
    }
  }
}

/** All terminal commands in this menu transfer directly to a new layer.
 * Capture the selected command before the menu settles back to its trigger. */
export function handoffMenu(trigger: HTMLElement, panel: HTMLElement, signal: AbortSignal,
  present: (key: string, source: LayerSource) => void, fallback?: HTMLElement) {
  const motion = menuMotion(trigger,panel,signal)
  const layer = anchor(trigger,panel,signal,motion)
  let choice: DOMRectReadOnly | undefined
  const close = (restore?: boolean) => {
    const command = panel.querySelector<HTMLElement>('[data-chosen]')
    choice = command?.getBoundingClientRect()
    if (command && document.activeElement instanceof HTMLElement && panel.contains(document.activeElement)) {
      // Prevent the browser's popover dismissal from refocusing the launcher.
      document.activeElement.blur()
    }
    layer.close(!command && restore)
  }
  return bindMenu(trigger,panel,signal,key => {
    present(key,{trigger,...(choice && {rect:choice}),...(fallback && {fallback})})
    choice = undefined
  },motion,{ ...layer,close })
}
