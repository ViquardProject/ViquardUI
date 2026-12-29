import { shapeFlight, stopMorph } from './morph.js'
import { adaptive, contactCurve, expandCurve, glideCurve, revealCurve, seatCurve, presence as msFor } from '../tokens/timing.js'
import { motionAllowed, watchMotion } from './preferences.js'
const running = new WeakMap<HTMLElement, Animation>()
type View = 'panel' | 'alert' | 'sheet' | 'hint' | 'list'

export const noMotion = () => !motionAllowed()

export function stopSurface(el: HTMLElement) {
  const animation = running.get(el)
  if (!animation) return
  running.delete(el)
  stopMorph(el)
  animation.cancel()
}

type Pose = { transform: string, opacity: number }
function plan(el: HTMLElement, kind: View, incoming: boolean, fresh: boolean) {
  const touch = matchMedia('(pointer: coarse)').matches
  const inspector = el.matches('dialog[data-side=""]')
  const edge = inspector && !matchMedia('(max-width:540px)').matches
  const sheet = kind === 'sheet' || inspector && !edge
  const alert = kind === 'alert'
  const small = kind === 'list'
  const bubble = fresh && !incoming && kind === 'panel' && el.matches('.vq-float.vq-callout')
  const retreat = bubble && touch
  const pivot = bubble && !touch
  const duration = edge ? (incoming ? 312 : 244) : incoming ? (touch || sheet ? msFor.touchEnter : msFor.enter) :
    sheet ? msFor.sheetExit : alert ? (touch ? msFor.touchAlertExit : msFor.alertExit) :
    pivot ? msFor.calloutExit : retreat ? msFor.touchCalloutExit : touch ? msFor.touchExit : msFor.exit
  const sign = edge && getComputedStyle(el).direction === 'rtl' ? -1 : 1
  const closed = edge ? 'translateX(calc(' + sign*100 + '% + ' + sign*24 + 'px))' :
    sheet ? 'translateY(calc(100% + 18px))' : alert ? 'scale(.96)' :
    el.matches('[role=listbox]') ? 'scale(.968,.79)' : small ? 'translateY(-3px) scale(.958)' : touch ? 'scale(.30)' : 'scale(.90)'
  return { touch, edge, sheet, alert, small, pivot, retreat, closed, ms:duration*(small ? .81 : 1) }
}

type Plan = ReturnType<typeof plan>
const rest = { transform:'none', opacity:1 }
function frames(p: Plan, first: Pose, incoming: boolean, fresh: boolean): Keyframe[] {
  const { sheet,edge,small,pivot,retreat,closed,touch }=p
  if (incoming) {
    if (p.alert) return [{ ...first, easing:revealCurve },rest]
    // Avoid any scale overshoot on text-heavy drawers. A short reversal
    // never replays the crest of the initial presentation.
    if (sheet || edge || small || !fresh) return [
      { ...first, easing: small ? revealCurve : glideCurve },
      { opacity:1,offset:sheet || edge ? .58 : .72 }, rest
    ]
    const lift = touch ? 1.016 : 1.008
    return [{ ...first,easing:expandCurve },{ opacity:1,offset:.48 },
      { transform:'scale(' + lift + ')', offset:.72,easing:seatCurve },rest]
  }
  if (pivot) return [first,
    { ...rest, offset: .14 },
    { transform: 'scale(.85)', opacity: .87, offset: .38 },
    { transform: 'scale(.60)', opacity: .55, offset: .58 },
    { transform: 'scale(.32)', opacity: .16, offset: .81 },
    { transform: 'scale(.18)', opacity: 0 }]
  if (retreat) return [first,
    { transform: 'scale(.966)', opacity: .99, offset: .35 },
    { transform: 'scale(.57)', opacity: .90, offset: .66 },
    { transform: 'scale(.2)', opacity: 0 }]
  return [{...first,easing:small ? contactCurve : seatCurve},
    { opacity:first.opacity * .82,offset:sheet || edge ? .46 : .28,easing:seatCurve },
    { transform:closed,opacity:0 }]
}

function remaining(el: HTMLElement, p: Plan, first: Pose, incoming: boolean) {
  const m = new DOMMatrixReadOnly(first.transform === 'none' ? undefined : first.transform)
  const gap = p.edge ? Math.abs(m.m41)/(el.offsetWidth+24) : p.sheet ? Math.abs(m.m42)/(el.offsetHeight+18) :
    Math.abs(1-m.a)/(1-Number(p.closed.match(/scale\(([0-9.]+)/)?.[1] || 0))
  return Math.max(.26,Math.sqrt(Math.min(1,Math.max(incoming ? gap : 1-gap,Math.abs(Number(incoming)-first.opacity)))))
}

function animate(el: HTMLElement, kind: View, incoming: boolean, previous?: Animation) {
  const desktopAlert=kind==='alert' && !matchMedia('(pointer: coarse)').matches
  const morph=kind==='hint'?null:desktopAlert?undefined:shapeFlight(el,incoming,kind==='list',previous)
  if(morph)return morph
  const style=getComputedStyle(el)
  const opacity=!previous && incoming?0:Number(style.opacity)
  if(morph===null) {
    const duration=(incoming?adaptive.fade:adaptive.exit)*Math.abs(Number(incoming)-opacity)
    const fade=el.animate([{opacity},{opacity:Number(incoming)}],{duration,fill:'both'})
    fade.id='vq-fade'
    return fade
  }
  const p=plan(el,kind,incoming,!previous)
  const first={transform:!previous && incoming?p.closed:style.transform,opacity}
  const duration=p.ms*(previous?remaining(el,p,first,incoming):1)
  return el.animate(frames(p,first,incoming,!previous), {
    duration, easing:p.retreat ? 'cubic-bezier(.47,.01,.4,.99)' : 'linear', fill:'both'
  })
}

/** Read the composed pose before cancelling. Reversals scale duration with
 * remaining distance, with no new delay, jump to zero or stale close event. */
export function travel(el: HTMLElement, kind: View, incoming: boolean, end?: () => void) {
  const previous=running.get(el)
  if(incoming)el.removeAttribute('data-leaving')
  if (!el.animate || noMotion() || !el.isConnected) {
    stopSurface(el)
    end?.()
    return
  }
  const animation=animate(el,kind,incoming,previous)
  previous?.cancel()
  running.set(el,animation)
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
    panel.matches('.vq-nav-confirm,[data-vq-alert]') ? 'alert' : 'panel'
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
  // The platform queues close. A new showModal() can run before it arrives.
  panel.addEventListener('close', () => { if (!panel.open) clear() }, { signal })
  signal.addEventListener('abort', clear, { once: true })
}
