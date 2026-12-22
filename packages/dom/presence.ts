import { presence as msFor } from '../tokens/timing.js'
import { motionAllowed, watchMotion } from './preferences.js'
const running = new WeakMap<HTMLElement, Animation>()
type View = 'panel' | 'alert' | 'sheet' | 'hint' | 'list'

export const noMotion = () => !motionAllowed()

export function stopSurface(el: HTMLElement) {
  running.get(el)?.cancel()
  running.delete(el)
}

/** Independent opacity/geometry curves keep the label legible until the final retreat.
    Reversal starts from the presented matrix, never a replay of the entire entrance. */
export function travel(el: HTMLElement, kind: View, incoming: boolean, end?: () => void) {
  const previous = running.get(el)
  if (!el.animate || noMotion() || !el.isConnected) {
    stopSurface(el)
    end?.()
    return
  }
  const touch = matchMedia('(pointer: coarse)').matches
  const sheet = kind === 'sheet'
  const alert = kind === 'alert'
  const small = kind === 'hint' || kind === 'list'
  const bubble = !previous && !incoming && kind === 'panel' && el.matches('.vq-float.vq-callout')
  const retreat = bubble && touch
  const pivot = bubble && !touch
  const duration = incoming ? (touch ? msFor.touchEnter : msFor.enter) : sheet ? msFor.sheetExit :
    alert ? (touch ? msFor.touchAlertExit : msFor.alertExit)
    : pivot ? msFor.calloutExit : retreat ? msFor.touchCalloutExit : touch ? msFor.touchExit : msFor.exit
  const rest = 'translateY(0) scale(1)'
  const closed = sheet ? 'translateY(calc(100% + 18px))' : alert ? 'scale(.96)'
    : small ? 'translateY(-3px) scale(.958)' : touch ? 'scale(.30)' : 'scale(.90)'
  const style = getComputedStyle(el)
  const first = !previous && incoming ? { transform: closed, opacity: 0 } :
    { transform: style.transform, opacity: Number(style.opacity) }
  previous?.cancel()
  const lift = small ? 1.004 : touch ? 1.016 : 1.008
  const enter = [first,
    { transform: 'scale(' + lift + ')', opacity: 1, offset: .72 },
    { transform: rest, opacity: 1 }]
  const exit = pivot ? [first,
    { transform: rest, opacity: 1, offset: .14 },
    { transform: 'scale(.85)', opacity: .87, offset: .38 },
    { transform: 'scale(.60)', opacity: .55, offset: .58 },
    { transform: 'scale(.32)', opacity: .16, offset: .81 },
    { transform: 'scale(.18)', opacity: 0 },
  ] : retreat ? [first,
    { transform: 'scale(.966)', opacity: .99, offset: .35 },
    { transform: 'scale(.57)', opacity: .90, offset: .66 },
    { transform: 'scale(.2)', opacity: 0 },
  ] : [first,
    { opacity: Number(first.opacity) * .82, offset: sheet ? .74 : .32 },
    { transform: closed, opacity: 0 }]
  const animation = el.animate(incoming ? enter : exit, {
    duration: duration * (small ? .81 : 1) * (previous ? .78 : 1),
    easing: incoming ? 'cubic-bezier(.2,.64,.27,1)' :
      pivot ? 'linear' : sheet ? 'cubic-bezier(.26,.14,.26,1)' : retreat ? 'cubic-bezier(.47,.01,.4,.99)' : 'cubic-bezier(.28,.02,.32,1)',
    fill: 'both',
  })
  running.set(el, animation)
  watchMotion(animation)
  const finish = () => {
    if (running.get(el) !== animation) return
    running.delete(el)
    end?.()
    animation.cancel()
  }
  void animation.finished.then(finish, finish)
}

export function dismissModal(panel: HTMLDialogElement, result = '') {
  if (!panel.open || panel.hasAttribute('data-leaving')) return
  panel.setAttribute('data-leaving', '')
  const type = panel.hasAttribute('data-compact') ? 'sheet' :
    panel.classList.contains('vq-nav-confirm') ? 'alert' : 'panel'
  travel(panel, type, false, () => {
    if (panel.open) panel.close(result)
    panel.removeAttribute('data-leaving')
  })
}

export function modalExit(panel: HTMLDialogElement, signal: AbortSignal) {
  panel.addEventListener('cancel', e => {
    e.preventDefault()
    dismissModal(panel)
  }, { signal })
  panel.addEventListener('submit', e => {
    if (e.defaultPrevented || !(e.target instanceof HTMLFormElement) || e.target.method !== 'dialog') return
    e.preventDefault()
    dismissModal(panel, e.submitter instanceof HTMLButtonElement ? e.submitter.value : '')
  }, { signal })
  const clear = () => {
    stopSurface(panel)
    panel.removeAttribute('data-leaving')
  }
  panel.addEventListener('close', clear, { signal })
  signal.addEventListener('abort', clear, { once: true })
}
