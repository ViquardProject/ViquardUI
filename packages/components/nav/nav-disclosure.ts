import { folder as msFor } from '../../tokens/timing.js'
import { interruption } from '../../dom/preferences.js'
import { noMotion } from '../../dom/presence.js'

/** Leave details open for the closing frames. The summary stays focusable and owns the hit area. */
export function folderMotion(summary: HTMLElement, rows: HTMLElement, signal: AbortSignal, box?: HTMLDetailsElement) {
  let animation: Animation | undefined
  const isOpen = () => box ? box.open : !rows.hidden
  let wanted = isOpen()
  const prefs = interruption(() => finish())
  function display(open: boolean) {
    if (box) box.open = open
    else rows.hidden = !open
  }
  function finish() {
    if (!animation) return
    const previous = animation
    animation = undefined
    prefs.disconnect()
    display(wanted)
    previous.cancel()
    box?.removeAttribute('data-closing')
    rows.inert = false
    if (box) summary.removeAttribute('aria-expanded')
  }
  document.addEventListener('visibilitychange', finish, { signal })
  signal.addEventListener('abort', finish, { once: true })
  return (open: boolean) => {
    wanted = open
    if (!wanted && rows.contains(document.activeElement)) summary.focus({ preventScroll: true })
    if (!rows.animate || noMotion()) {
      finish()
      display(open)
      if (!box) summary.setAttribute('aria-expanded', String(open))
      return
    }
    const visible = isOpen() ? rows.getBoundingClientRect().height : 0
    const alpha = isOpen() ? getComputedStyle(rows).opacity : '.17'
    const offset = isOpen() ? getComputedStyle(rows).transform : 'translateY(-7px)'
    animation?.cancel()
    display(true)
    summary.setAttribute('aria-expanded', String(wanted))
    box?.toggleAttribute('data-closing', !wanted)
    rows.inert = !wanted
    const natural = rows.scrollHeight
    const fraction = Math.min(1, Math.abs(visible - (wanted ? natural : 0)) / Math.max(1, natural))
    const touch = matchMedia('(pointer: coarse)').matches
    const duration = (touch ? msFor.touchExpand : msFor.expand) * (wanted ? 1 : .91) * Math.sqrt(fraction)
    const next = rows.animate([
      { height: visible + 'px', opacity: alpha, transform: offset, overflow: 'hidden' },
      { height: (wanted ? natural : 0) + 'px', opacity: wanted ? 1 : .12,
        transform: wanted ? 'none' : 'translateY(-6px)', overflow: 'hidden' },
    ], { duration, easing: wanted ? 'cubic-bezier(.2,.79,.23,1)' : 'cubic-bezier(.3,.08,.24,1)', fill: 'both' })
    prefs.start()
    animation = next
    const done = () => { if (animation === next) finish() }
    void next.finished.then(done, done)
  }
}

export function disclosure(root: HTMLElement, signal: AbortSignal) {
  for (const box of root.querySelectorAll('details')) {
    const summary = box.querySelector('summary')
    const rows = box.querySelector<HTMLElement>('.vq-nav-list')
    if (!summary || !rows) continue
    const set = folderMotion(summary,rows,signal,box)
    summary.addEventListener('click', event => {
      if (event.defaultPrevented) return
      event.preventDefault()
      set(!box.open || box.hasAttribute('data-closing'))
    }, {signal})
  }
}
