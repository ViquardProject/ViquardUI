import { glideCurve, seatCurve, folder as msFor } from '../../tokens/timing.js'
import { interruption } from '../../dom/preferences.js'
import { noMotion } from '../../dom/presence.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'

/** While closing, the real detail stays visible underneath the sliding edge.
 * Keep drawer geometry separate from the slower parallax of the category list.
 * An interruption starts exactly where the opening edge is on screen. */
export function folderExit(panel: HTMLDialogElement, signal: AbortSignal) {
  const list = panel.querySelector<HTMLElement>('[data-index]')
  const detail = panel.querySelector<HTMLElement>('[data-depart]')
  const prefs = interruption(() => settle())
  let moving: Animation[] | undefined
  function clear() {
    prefs.disconnect()
    const previous = moving
    moving = undefined
    previous?.forEach(a => a.cancel())
    panel.removeAttribute('data-returning')
  }
  function settle() {
    if (!moving) return
    clear()
    if (panel.open) panel.close()
  }
  function back() {
    if (!panel.open || moving) return
    if (!list || !detail || !panel.animate || noMotion()) return panel.close()
    const width = panel.offsetWidth
    if (!width) return panel.close()
    const dir = getComputedStyle(panel).direction === 'rtl' ? -1 : 1
    const current = getComputedStyle(detail).visibility === 'hidden' ? 1 :
      Math.min(1, Math.abs(detail.getBoundingClientRect().x) / width)
    if (current < .015) return panel.close()
    panel.setAttribute('data-returning', '')
    const options = { duration: msFor.exit * Math.sqrt(current), easing: seatCurve, fill: 'both' } as const
    const slide = (item: HTMLElement, offset: number) => item.animate([1 - current, 1].map(x =>
      ({ transform: 'translateX(' + dir * x * offset + '%)' })), options)
    moving = [slide(panel,-100), slide(list,70)]
    prefs.start()
    const [edge] = moving
    const done = () => { if (moving?.[0] === edge) settle() }
    void edge!.finished.then(done, done)
  }
  panel.addEventListener('cancel', e => { e.preventDefault(); back() }, { signal })
  panel.addEventListener('submit', e => { e.preventDefault(); back() }, { signal })
  panel.addEventListener('close', () => { if (!panel.open) clear() }, { signal })
  window.addEventListener('resize', settle, { signal })
  document.addEventListener('visibilitychange', settle, { signal })
  signal.addEventListener('abort', clear, { once: true })
  return back
}

/** One layout change per toggle. Only currently visible elements translate.
 * Read the presentation before cancelling an interrupted journey. */
export function railMotion(signal: AbortSignal) {
  const group = new Set<Animation>()
  const prefs = interruption(() => stop())
  const stop = () => {
    prefs.disconnect()
    group.forEach(a => a.cancel())
    group.clear()
  }
  signal.addEventListener('abort', stop, { once: true })
  window.addEventListener('resize', stop, { signal })
  document.addEventListener('visibilitychange', stop, { signal })
  return (items: HTMLElement[], change: () => void) => {
    if (!items[0]?.animate || noMotion() || signal.aborted) { stop(); return change() }
    const before = items.map(el => el.getBoundingClientRect())
    stop()
    change()
    const after = items.map(el => el.getBoundingClientRect())
    const dock = items[0]?.hasAttribute('data-dock')
    const fraction = dock ? Math.min(1, Math.abs(before[0]!.x - after[0]!.x) / Math.max(1, after[0]!.width)) : 1
    const duration = msFor.enter * Math.sqrt(fraction)
    prefs.start()
    items.forEach((el, i) => {
      const from = before[i]!, to = after[i]!
      if (!from.width || !to.width || to.bottom < 0 || to.top >= innerHeight) return
      const x = from.x - to.x + (from.width - to.width) * .5
      const y = from.top - to.top
      if (!x && !y) return
      // The slot already has a resting transform in its folded layout.
      // Add independent translation to it and keep the inert glass visible
      // until the last frame. The handle follows the edge, ink the centre.
      const frames = dock && !i
        ? [{ translate: x + 'px', visibility: 'visible' }, { translate: '0px', visibility: 'visible' }]
        : [{ transform: `translate(${x}px,${y}px)` }, { transform: 'none' }]
      const animation = el.animate(frames, { duration, easing: glideCurve })
      animation.id = 'vq-rail'
      group.add(animation)
      animation.onfinish = animation.oncancel = () => {
        group.delete(animation)
        if (!group.size) prefs.disconnect()
      }
    })
    if (!group.size) prefs.disconnect()
  }
}

/** Optional toggle in the detail pane. Closing never detaches the desktop tree. */
export function foldRail(slot: HTMLElement, trigger: HTMLElement, signal: AbortSignal) {
  const travel = railMotion(signal)
  const parent = slot.parentElement!
  const detail = trigger.parentElement!
  const label = trigger.getAttribute('aria-label') || ''
  let collapsed = false
  function show(closed: boolean) {
    parent.toggleAttribute('data-folded', closed)
    slot.inert = closed
    trigger.setAttribute('aria-expanded', String(!closed))
    trigger.setAttribute('aria-label', closed ? parent.dataset.expand || label : label)
  }
  trigger.addEventListener('click', () => {
    collapsed = !collapsed
    travel([slot, ...detail.querySelectorAll<HTMLElement>(':scope > :not([hidden])')], () => show(collapsed))
  }, { signal })
  return (compact: boolean) => travel([], () => {
    // A container resize must also cancel a fold that is still translating the detail.
    trigger.hidden = compact
    show(!compact && collapsed)
  })
}

/** The 40/60 columns need room for the icon, padding and five body ems
 * on the leading side, and ten title ems inside the detail padding. */
export function watchRail(split: HTMLElement, signal: AbortSignal, change: (compact: boolean) => void) {
  const mobile = matchMedia('(max-width: 700px)')
  // Neither reading changes when the list moves or the user folds it.
  const type = document.createElement('i')
  type.className = 'vq-folder-size'
  type.setAttribute('aria-hidden', 'true')
  split.append(type)
  let compact: boolean | undefined, frame = 0
  function fit() {
    frame = 0
    const width = split.offsetWidth
    if (!width && !mobile.matches) return
    const font = getComputedStyle(type)
    const rail = (67 + 5 * parseFloat(font.width)) / .4
    const detail = (24 + 10 * parseFloat(font.height)) / .6
    const minimum = Math.ceil(2 + Math.max(rail, detail))
    const next = mobile.matches || width < minimum + (compact ? 16 : 0)
    if (next === compact) return
    compact = next
    change(next)
  }
  function schedule() { if (!frame) frame = requestFrame(fit) }
  const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(schedule)
  observer?.observe(split, { box: 'border-box' })
  observer?.observe(type)
  if (!observer) window.addEventListener('resize', schedule, { signal })
  mobile.addEventListener('change', schedule, { signal })
  signal.addEventListener('abort', () => {
    observer?.disconnect()
    cancelFrame(frame)
    type.remove()
  }, { once: true })
  fit()
}
