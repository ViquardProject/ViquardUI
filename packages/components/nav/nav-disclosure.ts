import { controlMotion } from '../../tokens/index.js'
import { contactCurve, folder as msFor } from '../../tokens/timing.js'
import { interruption } from '../../dom/preferences.js'
import { noMotion } from '../../dom/presence.js'

function foldTiming(inline: boolean, open: boolean, fraction: number): KeyframeAnimationOptions {
  // Inline files share the chevron's short timing. Trees and sidebars have
  // a separate travel and fade, calibrated for each pointer type.
  const distance = Math.sqrt(fraction)
  if (inline) return { duration: controlMotion.select.ms * distance, easing: contactCurve, fill: 'both' }
  const base = matchMedia('(pointer: coarse)').matches ? msFor.touchExpand : msFor.expand
  return {
    duration: base * (open ? 1 : .91) * distance,
    easing: open ? 'cubic-bezier(.2,.79,.23,1)' : 'cubic-bezier(.3,.08,.24,1)',
    fill: 'both'
  }
}

/** Leave details open for the closing frames. The summary stays focusable and owns the hit area. */
export function folderMotion(summary: HTMLElement, rows: HTMLElement, signal: AbortSignal, box?: HTMLDetailsElement) {
  const inline = !!box?.closest('.vq-nav-folders')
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
    // An inline folder reveals stationary text. Only the clipping edge moves.
    const visible = isOpen() ? rows.getBoundingClientRect().height : 0
    const from: Keyframe = { height: visible + 'px', overflow: 'hidden' }
    const to: Keyframe = { overflow: 'hidden' }
    if (!inline) {
      const style = isOpen() ? getComputedStyle(rows) : undefined
      from.opacity = style?.opacity ?? '.17'
      from.transform = style?.transform ?? 'translateY(-7px)'
      to.opacity = wanted ? 1 : .12
      to.transform = wanted ? 'none' : 'translateY(-6px)'
    }
    animation?.cancel()
    display(true)
    summary.setAttribute('aria-expanded', String(wanted))
    box?.toggleAttribute('data-closing', !wanted)
    rows.inert = !wanted
    const natural = rows.scrollHeight
    const target = wanted ? natural : 0
    to.height = target + 'px'
    const fraction = Math.min(1, Math.abs(visible - target) / Math.max(1, natural))
    const next = rows.animate([from,to], foldTiming(inline,wanted,fraction))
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
