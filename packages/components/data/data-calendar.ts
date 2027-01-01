import { stopSurface } from '../../dom/presence.js'
import { word } from '../shared/copy.js'
import { afterFormReset } from '../shared/field-reset.js'
import { calendar as msFor } from '../../tokens/timing.js'
import { CalendarGrid } from './data-calendar-grid.js'
import { timePicker } from './data-clock.js'
import { displayValue, localKind, localValue } from './data-local.js'
import { calendarMotion, watchMotion } from './data-calendar-motion.js'
import { listen } from './data-events.js'
import { followAnchor } from '../../dom/anchor.js'
import { surface } from '../../dom/surface.js'

interface Options {
  start: HTMLInputElement
  end?: HTMLInputElement
  form: HTMLFormElement
  panel: HTMLDialogElement
}

function reveal(panel: HTMLDialogElement, opening: boolean, previous?: Animation, done?: () => void) {
  const compact=panel.hasAttribute('data-touch')
  const current = previous || !opening ? getComputedStyle(panel) : null
  const start = current ? { opacity: Number(current.opacity), transform: current.transform } : { opacity: 0, transform: 'none' }
  if (previous) previous.onfinish = null
  previous?.cancel()
  if (!calendarMotion() || !panel.animate) {
    done?.()
    return
  }
  // On desktop the grid stays flush with its field. Keep the reading
  // surface stationary as the short AppKit opacity tail disappears.
  // A swipe can start on the very first frame. Keep the grid close to its
  // final bounds while lifting from the field, including after cancellation.
  const shown={transform:'none',opacity:1}
  const enter = previous ? [start,shown] : [{transform:compact ? 'scale(.965)' : 'scale(.987)',opacity:compact ? .58 : 0},
    { opacity:1,transform:compact ? 'scale(1.009)' : 'scale(1.005)',offset:.78 },shown]
  const exit = compact ? [start,{transform:'scale(.91)',opacity:0}] : [start,{...start,offset:.25},{...start,opacity:0}]
  const animation = panel.animate(opening ? enter : exit, {
    duration: opening ? (compact ? 178 : msFor.enter) * (previous ? Math.max(.22,1-start.opacity) : 1) : compact ? 143 : msFor.exit,
    easing: opening ? 'cubic-bezier(.22,.65,.28,1)' : compact ? 'cubic-bezier(.35,.04,.63,.89)' : 'linear',
    fill: opening ? 'none' : 'forwards',
  })
  if (done) animation.onfinish = done
  watchMotion(animation)
  return animation
}

function place(panel: HTMLDialogElement, trigger: HTMLElement, touch: boolean) {
  const line = trigger.parentElement ?? trigger
  const box = (line.querySelector('.vq-local-time') ?? trigger).getBoundingClientRect()
  const row = line.getBoundingClientRect()
  const view = window.visualViewport
  const left = (view?.offsetLeft ?? 0) + 8, top = (view?.offsetTop ?? 0) + 8
  const right = left + (view?.width ?? innerWidth) - 16
  const bottom = top + (view?.height ?? innerHeight) - 16
  const style = getComputedStyle(panel)
  const rtl = style.direction === 'rtl'
  const center = row.left + row.width / 2
  const fieldY = box.top + box.height / 2
  // Match the field when its width is within a few pixels of the compact grid.
  const flush = !touch && parseFloat(style.fontSize) <= 16 && box.width >= 212 && box.width <= 240
  panel.style.width = flush ? box.width + 'px' : ''
  panel.style.maxHeight = Math.max(0, bottom - top) + 'px'
  const w = panel.offsetWidth, h = panel.offsetHeight
  const desired = touch ? center - w / 2 : rtl ? box.right - w : box.left
  const x = touch && w > right - left ? (left + right - w) / 2 : Math.max(left, Math.min(right - w, desired))
  const above = box.bottom + h > bottom && box.top - top > bottom - box.bottom
  const targetY = touch ? fieldY + (above ? -h - 6 : 6) : above ? box.top - h + 1 : box.bottom - 1
  const y = Math.max(top, Math.min(bottom - h, targetY))
  panel.style.left = x + 'px'
  panel.style.top = y + 'px'
  panel.style.transformOrigin = touch ? (center - x) + 'px ' + (fieldY - y) + 'px'
    : (rtl ? 'right ' : 'left ') + (above ? 'bottom' : 'top')
  panel.dataset.side = above ? 'above' : 'below'
  panel.toggleAttribute('data-flush', flush && x === desired)
  if (!touch) line.dataset.calendarSide = panel.dataset.side
  // 软键盘压缩可视区域时，让当前时分和确认操作一起留在视野内。
  if (panel.querySelector('.vq-clock :focus') && panel.scrollHeight > panel.clientHeight) {
    panel.scrollTop = panel.scrollHeight
  }
  if (touch) panel.querySelector('[data-date]:focus')?.scrollIntoView({block:'nearest',inline:'nearest',behavior:'instant'})
  surface(panel, w, h)
}

// The optional host keeps touch hit testing local. showModal() makes every
// other control inert, forcing a full document style walk on open and close.
function touchLayer(panel: HTMLDialogElement) {
  const host = panel.parentElement
  return host?.classList.contains('vq-calendar-layer') && typeof host.showPopover === 'function' ? host : null
}

function containFocus(panel: HTMLDialogElement, signal: AbortSignal) {
  listen(signal, panel, 'keydown', event => {
    if (event.key !== 'Tab' || event.altKey || event.metaKey || event.ctrlKey) return
    const stops = [...panel.querySelectorAll<HTMLElement>('button,input,[tabindex]')]
      .filter(el => el.tabIndex >= 0 && !el.matches(':disabled') && el.getClientRects().length)
    const index = stops.indexOf(document.activeElement as HTMLElement)
    if (index >= 0 && (event.shiftKey ? index > 0 : index < stops.length - 1)) return
    event.preventDefault()
    stops[event.shiftKey ? stops.length - 1 : 0]?.focus()
  })
  listen(signal, document, 'focusin', event => {
    if (event.target instanceof Node && !panel.contains(event.target)) panel.focus({ preventScroll: true })
  })
}

function openPanel(panel: HTMLDialogElement, touch: boolean) {
  panel.toggleAttribute('data-touch', touch)
  const today = panel.querySelector<HTMLButtonElement>('[data-today]')
  if (today) {
    today.setAttribute('aria-label', word(panel,'today',{},today.textContent || ''))
    if (touch) panel.querySelector('.vq-calendar-actions')!.prepend(today)
    else panel.querySelector('[data-later]')!.before(today)
  }
  // Let a tap on the digits, rather than opening the time panel, invoke the keyboard.
  if (touch && panel.dataset.kind === 'time') {
    const label = panel.querySelector<HTMLElement>('[data-time-label]')!
    label.tabIndex = -1
    label.autofocus = true
  }
  const host = touch && touchLayer(panel)
  if (host) {
    host.popover = 'manual'
    host.showPopover()
    panel.setAttribute('aria-modal', 'true')
    panel.show()
  } else if (touch && typeof panel.showModal === 'function') panel.showModal()
  else if (typeof panel.show === 'function') panel.show()
  else panel.setAttribute('open', '')
  panel.scrollTop = 0
}

function hide(panel: HTMLDialogElement) {
  stopSurface(panel)
  panel.removeAttribute('data-closing')
  if (panel.open && typeof panel.close === 'function') panel.close()
  else panel.removeAttribute('open')
  const host = touchLayer(panel)
  if (host?.popover === 'manual') {
    if (host.matches(':popover-open')) host.hidePopover()
    host.removeAttribute('popover')
    panel.removeAttribute('aria-modal')
  }
  panel.querySelector('template[data-clock] + .vq-clock')?.remove()
  panel.getAnimations?.().forEach(animation => animation.cancel())
}

function wirePanel(
  panel: HTMLDialogElement, trigger: HTMLElement, touch: boolean,
  signal: AbortSignal, close: (apply: boolean, focus?: boolean) => void,
) {
  listen(signal, panel, 'cancel', event => { event.preventDefault(); close(false) })
  function escape(event: KeyboardEvent) {
    if (event.key !== 'Escape' || event.isComposing) return
    event.preventDefault()
    event.stopPropagation()
    close(false)
  }
  listen(signal, panel, 'keydown', escape)
  listen(signal, trigger, 'keydown', escape)
  listen(signal, panel.querySelector<HTMLElement>('[data-accept]')!, 'click', () => close(true))
  listen(signal, panel.querySelector<HTMLElement>('[data-dismiss]')!, 'click', () => close(false))
  const host = touch && touchLayer(panel)
  if (host) containFocus(panel, signal)
  let outside: number | undefined
  listen(signal, document, 'pointerdown', event => {
    if (!(event.target instanceof Node) || trigger.contains(event.target)) return
    if (event.target === host) {
      outside = event.pointerId
      event.preventDefault()
    } else if (event.target === panel && touch) {
      const b = panel.getBoundingClientRect()
      if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) {
        outside = event.pointerId
      }
    } else if (!panel.contains(event.target)) close(false, false)
  })
  listen(signal, document, 'pointerup', event => {
    if (event.pointerId === outside) close(false)
    outside = undefined
  })
  listen(signal, document, 'pointercancel', () => { outside = undefined })
  if (!touch) {
    listen(signal, document, 'focusin', event => {
      if (event.target instanceof Node && !panel.contains(event.target) && !trigger.contains(event.target)) close(false, false)
    })
    // A scroll queued before the calendar opened must not discard the first key press.
    followAnchor(trigger, signal, () => place(panel, trigger, false), () => close(false, false), false)
  } else if (typeof ResizeObserver !== 'undefined') {
    const size = new ResizeObserver(() => place(panel, trigger, true))
    size.observe(panel)
    signal.addEventListener('abort', () => size.disconnect(), { once: true })
  }
  const resize = () => place(panel, trigger, touch)
  listen(signal, window, 'resize', resize)
  window.visualViewport?.addEventListener('resize', resize, { signal })
  if (touch) window.visualViewport?.addEventListener('scroll', resize, { signal })
}

function commitDate(field: HTMLInputElement, value: string) {
  const displayed = displayValue(field, value)
  if (field.value === displayed) return
  field.value = displayed
  field.dispatchEvent(new Event('input', { bubbles: true }))
  field.dispatchEvent(new Event('change', { bubbles: true }))
}

function createPicker(
  { panel, start, end }: Options, field: HTMLInputElement, touch: boolean, signal: AbortSignal, apply: () => void,
) {
  const isStart = field === start
  panel.dataset.kind = localKind(field)
  if (panel.dataset.kind === 'time') {
    return timePicker(panel, localValue(field) || localValue(field, field.defaultValue), isStart, signal, apply)
  }
  return new CalendarGrid({ panel, field, other: isStart ? end : start, isStart, touch, apply }, signal)
}

export function bindCalendar(options: Options, signal: AbortSignal): void {
  if (signal.aborted) return
  const { form, start, end, panel } = options
  let opened: HTMLButtonElement | undefined
  let session: AbortController | undefined
  let dismiss: (() => void) | undefined
  let transition: Animation | undefined
  function clear() {
    session?.abort()
    opened?.setAttribute('aria-expanded', 'false')
    opened = undefined
    if (transition) transition.onfinish = null
    transition?.cancel()
    transition = undefined
    hide(panel)
  }
  function open(trigger: HTMLButtonElement, field: HTMLInputElement, touch: boolean) {
    if (trigger === opened && dismiss) return dismiss()
    if (field.matches(':disabled') || field.readOnly || signal.aborted) return clear()
    // Re-grabbing a desktop calendar during its fade keeps the same anchor,
    // top layer and opacity. Other fields still get a fresh placement.
    if (trigger === opened && touch===panel.hasAttribute('data-touch')) panel.removeAttribute('data-closing')
    else clear()
    const scope = session = new AbortController()
    opened = trigger
    scope.signal.addEventListener('abort', () => trigger.parentElement?.removeAttribute('data-calendar-side'), { once: true })
    trigger.setAttribute('aria-expanded', 'true')
    panel.querySelector('strong')!.textContent = word(panel,field === start ? 'start' : 'end',{},trigger.getAttribute('aria-label') || '')
    const picker = createPicker(options, field, touch, scope.signal, () => close(true))
    function close(apply: boolean, restore = true) {
      if (scope.signal.aborted) return
      const invalid = panel.querySelector<HTMLInputElement>('.vq-clock [aria-invalid=true]')
      if (apply && invalid) return invalid.focus()
      scope.abort()
      trigger.setAttribute('aria-expanded', 'false')
      dismiss = undefined
      if (apply && !field.matches(':disabled') && !field.readOnly) commitDate(field, picker.value())
      if (scope !== session || opened !== trigger) return
      panel.setAttribute('data-closing', '')
      transition = reveal(panel, false, transition, () => {
        opened = undefined
        hide(panel)
        if (restore && trigger.isConnected) trigger.focus({ preventScroll: true })
      })
    }
    dismiss = () => close(false)
    openPanel(panel, touch)
    place(panel, trigger, touch)
    picker.focus()
    transition = reveal(panel, true, transition)
    wirePanel(panel, trigger, touch, scope.signal, close)
  }
  for (const button of form.querySelectorAll<HTMLButtonElement>('[data-calendar]')) {
    const field = button.dataset.calendar === 'start' ? start : end
    if (field) watchTrigger(button, field, signal, touch => open(button, field, touch))
  }
  afterFormReset(form, signal, clear)
  signal.addEventListener('abort', clear, { once: true })
}

function watchTrigger(
  button: HTMLButtonElement, field: HTMLInputElement, signal: AbortSignal, open: (touch: boolean) => void,
) {
  let pointer = ''
  listen(signal, button, 'pointerdown', event => { pointer = event.pointerType })
  listen(signal, button, 'click', event => {
    const touch = pointer === 'touch' || (!pointer && matchMedia('(pointer:coarse)').matches)
    open(Boolean(event.detail && touch) || innerWidth < 520)
    pointer = ''
  })
  listen(signal, field, 'keydown', event => {
    if (event.key === 'ArrowDown' && event.altKey) {
      event.preventDefault()
      open(innerWidth < 520)
    }
  })
}
