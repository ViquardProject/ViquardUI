import { calendar as msFor } from '../../tokens/timing.js'
import { CalendarGrid } from './data-calendar-grid.js'
import { calendarMotion, watchMotion } from './data-calendar-motion.js'
import { listen } from './data-events.js'
import { followAnchor } from '../../dom/anchor.js'
import { surface } from '../../dom/surface.js'

interface Options {
  start: HTMLInputElement
  end: HTMLInputElement
  form: HTMLFormElement
  panel: HTMLDialogElement
}

// iOS 27.3 紧凑日期面板的松手样本。缩放和透明度各自沿实录节奏变化。
function retract(start: { opacity: number, transform: string }) {
  return [
    start, { ...start, offset: .16 },
    { transform: 'scale(.95)', opacity: 1, offset: .22 },
    { transform: 'scale(.87)', opacity: .99, offset: .32 },
    { transform: 'scale(.68)', opacity: .71, offset: .45 },
    { transform: 'scale(.5)', opacity: .44, offset: .58 },
    { transform: 'scale(.33)', opacity: .23, offset: .72 },
    { transform: 'scale(.21)', opacity: .1, offset: .84 },
    { transform: 'scale(.13)', opacity: 0 },
  ]
}

function reveal(panel: HTMLDialogElement, opening: boolean, previous?: Animation, done?: () => void) {
  const current = getComputedStyle(panel)
  const start = { opacity: Number(current.opacity), transform: current.transform }
  previous?.cancel()
  if (!calendarMotion() || !panel.animate) {
    done?.()
    return
  }
  const compact = panel.hasAttribute('data-touch')
  const edge = compact ? 'scale(.27)' : 'scale(.987)'
  const closed = { transform: edge, opacity: 0 }
  const shown = { transform: 'none', opacity: 1 }
  const enter = [closed, { opacity: 1, transform: compact ? 'scale(1.012)' : 'scale(1.005)', offset: .78 }, shown]
  // Mac sample 87 still showed the anchored calendar at 7 ms. Frame 88 was clear by 32 ms.
  const exit = compact ? [start, closed] : [start, { ...start, offset: .25 }, { ...start, opacity: 0 }]
  const tail = !opening && compact && start.opacity > .98 &&
    (start.transform === 'none' || (typeof DOMMatrix !== 'undefined' && new DOMMatrix(start.transform).a > .96))
  const animation = panel.animate(opening ? enter : tail ? retract(start) : exit, {
    duration: compact ? (opening ? msFor.sheetEnter : msFor.sheetExit) : opening ? msFor.enter : msFor.exit,
    easing: opening ? 'cubic-bezier(.22,.65,.28,1)' : 'linear',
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
  const rtl = getComputedStyle(panel).direction === 'rtl'
  const center = row.left + row.width / 2
  const fieldY = box.top + box.height / 2
  // Match the field when its width is within a few pixels of the compact grid.
  const flush = !touch && Math.abs(box.width - 218) <= 6
  panel.style.width = flush ? box.width + 'px' : ''
  const w = panel.offsetWidth, h = panel.offsetHeight
  const desired = touch ? center - w / 2 : rtl ? box.right - w : box.left
  const x = Math.max(left, Math.min(right - w, desired))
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
  surface(panel, w, h)
}

function openPanel(panel: HTMLDialogElement, touch: boolean) {
  panel.toggleAttribute('data-touch', touch)
  const today = panel.querySelector<HTMLButtonElement>('[data-today]')!
  today.setAttribute('aria-label', '今天')
  if (touch) panel.querySelector('.vq-calendar-actions')!.prepend(today)
  else panel.querySelector('[data-later]')!.before(today)
  if (touch && typeof panel.showModal === 'function') panel.showModal()
  else if (typeof panel.show === 'function') panel.show()
  else panel.setAttribute('open', '')
}

function hide(panel: HTMLDialogElement) {
  panel.removeAttribute('data-closing')
  if (panel.open && typeof panel.close === 'function') panel.close()
  else panel.removeAttribute('open')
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
  let outside: number | undefined
  listen(signal, document, 'pointerdown', event => {
    if (!(event.target instanceof Node) || trigger.contains(event.target)) return
    if (event.target === panel && touch) {
      const b = panel.getBoundingClientRect()
      if (event.clientX < b.left || event.clientX > b.right || event.clientY < b.top || event.clientY > b.bottom) {
        outside = event.pointerId
      }
    } else if (!panel.contains(event.target)) close(false, false)
  })
  listen(signal, document, 'pointerup', event => {
    if (event.pointerId === outside) close(true)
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
  listen(signal, window, 'resize', () => place(panel, trigger, touch))
}

export function bindCalendar(options: Options, signal: AbortSignal): void {
  const { form, start, end, panel } = options
  let opened: HTMLButtonElement | undefined
  let session: AbortController | undefined
  let dismiss: (() => void) | undefined
  let transition: Animation | undefined
  function clear() {
    session?.abort()
    opened?.setAttribute('aria-expanded', 'false')
    opened = undefined
    transition?.cancel()
    hide(panel)
  }
  function open(trigger: HTMLButtonElement, field: HTMLInputElement, touch: boolean) {
    if (trigger === opened) return dismiss?.()
    clear()
    if (field.disabled || field.readOnly || signal.aborted) return
    const scope = session = new AbortController()
    opened = trigger
    scope.signal.addEventListener('abort', () => trigger.parentElement?.removeAttribute('data-calendar-side'), { once: true })
    trigger.setAttribute('aria-expanded', 'true')
    panel.querySelector('strong')!.textContent = field === start ? '开始日期' : '结束日期'
    const other = field === start ? end : start
    const grid = new CalendarGrid({ panel, field, other, touch, apply: () => close(true) }, scope.signal)
    function close(apply: boolean, restore = true) {
      if (scope.signal.aborted) return
      scope.abort()
      opened = undefined
      trigger.setAttribute('aria-expanded', 'false')
      if (apply && field.value !== grid.value()) {
        field.value = grid.value()
        field.dispatchEvent(new Event('input', { bubbles: true }))
        field.dispatchEvent(new Event('change', { bubbles: true }))
      }
      dismiss = undefined
      panel.setAttribute('data-closing', '')
      transition = reveal(panel, false, transition, () => {
        hide(panel)
        if (restore && trigger.isConnected) trigger.focus({ preventScroll: true })
      })
    }
    dismiss = () => close(false)
    openPanel(panel, touch)
    place(panel, trigger, touch)
    grid.focus()
    transition = reveal(panel, true)
    wirePanel(panel, trigger, touch, scope.signal, close)
  }
  for (const button of form.querySelectorAll<HTMLButtonElement>('[data-calendar]')) {
    const field = button.dataset.calendar === 'start' ? start : end
    watchTrigger(button, field, signal, touch => open(button, field, touch))
  }
  listen(signal, form, 'reset', clear)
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
