import { picker as msFor, revealCurve } from '../../tokens/timing.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { anchorMorph } from '../../dom/morph.js'
import { watchMotion } from '../../dom/preferences.js'
import { followAnchor } from '../../dom/anchor.js'
import { surface } from '../../dom/surface.js'
import { listen } from './data-events.js'
import { bindValue } from '../shared/field-value.js'
import { menuFlex } from '../shared/panel-pull.js'
import { noMotion, stopSurface, travel } from '../../dom/presence.js'

/** Keep the same opening edge when filtering a list. Only resize/scroll may flip it. */
function place(anchor: HTMLElement, panel: HTMLElement, entering = false) {
  const box = anchor.getBoundingClientRect()
  const view = window.visualViewport
  const left = view?.offsetLeft ?? 0
  const top = view?.offsetTop ?? 0
  const width = view?.width ?? innerWidth
  const height = view?.height ?? innerHeight
  const above = box.top - top - 12
  const below = top + height - box.bottom - 12
  const popup = panel.matches('[role=menu]') && !matchMedia('(pointer:coarse)').matches
  const target = anchor.matches('[role=search]') ? 144 : 206
  const up = !popup && below < target && above > below
  const size = Math.min(box.width, width - 16)
  const limit = Math.max(52, Math.min(320, popup ? height - 16 : up ? above : below))
  panel.toggleAttribute('data-above', up)
  panel.style.width = size + 'px'
  panel.style.maxHeight = limit + 'px'
  let x = box.left
  let y = box.bottom + 4
  if (popup) {
    // AppKit's check column overhangs the field. Align using real line boxes at
    // any zoom, including wrapped labels and a scrolled list of options.
    const row = panel.querySelector<HTMLElement>('[aria-checked=true]') ?? panel.firstElementChild
    if (row instanceof HTMLElement) {
      const offset = row.offsetTop + row.offsetHeight / 2 + panel.clientTop
      if (entering && panel.scrollHeight > panel.clientHeight) panel.scrollTop = offset - panel.clientHeight / 2
      const style = getComputedStyle(anchor)
      const inset = parseFloat(getComputedStyle(row).paddingInlineStart) + parseFloat(getComputedStyle(panel).paddingInlineStart)
      const shift = inset - parseFloat(style.paddingInlineStart)
      x += style.direction === 'rtl' ? shift : -shift
      y = box.top + box.height / 2 - offset + panel.scrollTop
      y = Math.max(top + 8, Math.min(top + height - 8 - panel.offsetHeight, y))
    }
  }
  panel.style.left = Math.max(left + 8, Math.min(left + width - size - 8, x)) + 'px'
  panel.style.top = up ? 'auto' : y + 'px'
  panel.style.bottom = up ? innerHeight - box.top + 4 + 'px' : 'auto'
  surface(panel)
}

/** Mouse tracking is opt-in. A pointer parked above the menu must never
 * override an arrow-key highlight, even when the options are replaced. */
function trackRow(anchor: HTMLElement, panel: HTMLElement, signal: AbortSignal) {
  function mark(row?: Element | null) {
    const previous = panel.querySelector('[data-hot]')
    if (previous === row) return
    previous?.removeAttribute('data-hot')
    row?.setAttribute('data-hot', '')
  }
  function track(event: Event) {
    if (event.target instanceof Element && event.target.parentElement === panel) mark(event.target)
  }
  listen(signal, panel, 'focusin', track)
  listen(signal, panel, 'pointerdown', track)
  listen(signal, panel, 'pointermove', event => {
    if (event.pointerType === 'mouse') track(event)
  })
  listen(signal, anchor, 'keydown', () => mark())
  return (closing: boolean) => {
    if (!closing) mark()
    else if (!panel.querySelector('[data-hot]')) {
      const id = anchor.getAttribute('aria-activedescendant')
      if (id) mark(document.getElementById(id))
    }
  }
}

/** Desktop menu tracking ends in-place. Preserve row, check and text through
 * the short opacity tail. Touch uses the same interruptible travel as popovers. */
function pickerMotion(panel: HTMLElement) {
  let fade: Animation | undefined
  function stop() {
    stopSurface(panel)
    fade?.cancel()
    fade = undefined
  }
  function run(incoming: boolean, end?: () => void) {
    if (panel.matches('[role=listbox]') || matchMedia('(pointer:coarse)').matches) {
      return travel(panel, 'list', incoming, end)
    }
    const opacity = incoming && !fade ? 0 : Number(getComputedStyle(panel).opacity)
    stop()
    if (noMotion() || !panel.animate) return end?.()
    // Reversing a nearly hidden menu takes only the distance left to fade.
    // Keep the short tracking entry distinct from the longer dismissal.
    const to = Number(incoming), distance = Math.abs(to - opacity)
    if (!distance) return end?.()
    const animation = panel.animate([{ opacity }, { opacity: to }], {
      duration: (incoming ? msFor.enter : msFor.exit) * Math.sqrt(distance),
      easing: incoming ? revealCurve : 'cubic-bezier(.32,.08,.32,1)',
      fill: 'both',
    })
    fade = animation
    watchMotion(animation)
    animation.onfinish = () => {
      if (animation !== fade) return
      end?.()
      stop()
    }
  }
  return { stop, run }
}

function observe(anchor: HTMLElement, panel: HTMLElement, signal: AbortSignal,
  position: () => void, leave: () => void) {
  const outside = (event: Event) => {
    const target = event.target as Node
    if (!anchor.contains(target) && !panel.contains(target)) leave()
  }
  listen(signal, document, 'pointerdown', outside)
  listen(signal, document, 'focusin', outside)
  followAnchor(anchor, signal, () => fitChoices(anchor, panel), leave, false)
  // 只在视口变化遮挡输入框时调整滚动位置。用户主动滚走仍应关闭列表。
  const view = window.visualViewport
  const resize = () => {
    const field = document.activeElement
    if (field instanceof HTMLInputElement && anchor.contains(field) && !anchor.hasAttribute('popover')) {
      const box = field.getBoundingClientRect(), top = view?.offsetTop ?? 0
      // A sticky toolbar can cover a field that still lies inside the viewport.
      const inset = parseFloat(getComputedStyle(document.documentElement).scrollPaddingTop) || 0
      if (box.top < top + inset || box.bottom > top + (view?.height ?? innerHeight)) {
        field.scrollIntoView({ block:'center', inline:'nearest', behavior:'instant' })
      }
    }
    position()
  }
  window.addEventListener('resize', resize, { signal })
  view?.addEventListener('resize', resize, { signal })
  view?.addEventListener('scroll', position, { signal })
}

// 只滚动菜单内部。在触摸菜单打开或键盘压缩列表时保留焦点和页面位置。
export function revealChoice(panel: HTMLElement, active: HTMLElement) {
  const top = active.offsetTop, bottom = top + active.offsetHeight
  if (top < panel.scrollTop) panel.scrollTop = top
  else if (bottom > panel.scrollTop + panel.clientHeight) panel.scrollTop = bottom - panel.clientHeight
}

// A resize can trigger a second scroll after the first placement. Keep
// the highlighted row in view whichever notification arrives last.
function fitChoices(bounds: HTMLElement, panel: HTMLElement) {
  place(bounds, panel)
  const active = panel.querySelector<HTMLElement>(':focus,[aria-selected=true]')
  if (active) revealChoice(panel, active)
}

export function choicePanel(anchor: HTMLElement, panel: HTMLElement, signal: AbortSignal, dismiss?: () => void, bounds = anchor) {
  const track = trackRow(anchor, panel, signal)
  const motion = pickerMotion(panel)
  let session: AbortController | undefined
  let frame = 0
  panel.setAttribute('popover', 'manual')
  panel.classList.add('vq-choices')
  function position() {
    if (session && !frame) frame = requestFrame(() => {
      frame = 0
      if (!session) return
      fitChoices(bounds, panel)
    })
  }
  const resize = typeof ResizeObserver === 'function' ? new ResizeObserver(() => position()) : null
  function hide() {
    if (!panel.hidden && panel.isConnected) panel.hidePopover?.()
    panel.hidden = true
  }
  function close() {
    if (!session) return
    session.abort()
    session = undefined
    resize?.disconnect()
    cancelFrame(frame)
    frame = 0
    anchor.setAttribute('aria-expanded', 'false')
    track(true)
    panel.inert = true
    motion.run(false, hide)
  }
  function open() {
    if (signal.aborted || session) return
    session = new AbortController()
    menuFlex(panel,session.signal)
    anchor.setAttribute('aria-expanded', 'true')
    panel.inert = false
    track(false)
    // Keep typeahead input and its caret exposed at every frame. A standalone
    // touch menu can still grow from its trigger, which owns no editable text.
    if (panel.matches('[role=menu]') && matchMedia('(pointer:coarse)').matches) anchorMorph(panel,anchor)
    if (panel.hidden) {
      panel.hidden = false
      panel.showPopover?.()
    }
    place(bounds, panel, true)
    observe(bounds, panel, session.signal, position, dismiss ?? close)
    resize?.observe(panel)
    resize?.observe(bounds)
    motion.run(true, () => panel.removeAttribute('data-enter'))
  }
  signal.addEventListener('abort', () => {
    close()
    motion.stop()
    hide()
  }, { once: true })
  return { open, close, visible: () => !!session }
}

type RegionRow = { button: HTMLButtonElement, option: HTMLOptionElement }

function visible(option: HTMLOptionElement) {
  return !option.hidden && !option.closest('optgroup[hidden]')
}

function available(select: HTMLSelectElement, { button, option }: RegionRow) {
  // Mutations can precede delivery of the observer, even during focus return.
  return select.options[Number(button.value)] === option && visible(option) && !option.matches(':disabled')
}

function regionRows(select: HTMLSelectElement, panel: HTMLElement) {
  // A touch menu may still be morphing back into its button. Keep the
  // rendered rows so the reverse transition can inherit their current pose.
  const previous = panel.querySelectorAll<HTMLButtonElement>('[role=menuitemradio]')
  const rows = Array.from(select.options).filter(visible).map((option, slot) => {
    const row = previous[slot] ?? document.createElement('button')
    row.type = 'button'
    row.tabIndex = -1
    row.setAttribute('role', 'menuitemradio')
    row.setAttribute('aria-checked', String(option.selected))
    if (row.textContent !== option.label) row.textContent = option.label
    row.disabled = option.matches(':disabled')
    row.value = String(option.index)
    row.dataset.value = option.value
    return { button: row, option }
  })
  if (previous.length !== rows.length) panel.replaceChildren(...rows.map(row => row.button))
  return rows
}

function menuKeys(event: KeyboardEvent, rows: HTMLButtonElement[], leave: () => void) {
  if (event.isComposing || event.metaKey || event.ctrlKey) return
  const index = rows.findIndex(row => document.activeElement === row)
  const count = rows.length
  if (event.key === 'Escape' || event.key === 'Tab') {
    leave()
    if (event.key === 'Tab') return
  } else if (event.key === 'ArrowDown') rows[(index + 1) % count]?.focus()
  else if (event.key === 'ArrowUp') rows[(index + count - 1) % count]?.focus()
  else if (event.key === 'Home') rows[0]?.focus()
  else if (event.key === 'End') rows[count - 1]?.focus()
  else return
  event.preventDefault()
}

function choose(select: HTMLSelectElement, rows: RegionRow[], row: RegionRow) {
  if (select.matches(':disabled') || !available(select, row) || row.option.selected) return
  rows.forEach(item => item.button.setAttribute('aria-checked', String(item === row)))
  select.selectedIndex = row.option.index
  select.dispatchEvent(new Event('input', { bubbles: true }))
  select.dispatchEvent(new Event('change', { bubbles: true }))
}

/** The original select owns the submitted value, change events and reset behavior. */
export function bindSelect(
  select: HTMLSelectElement, button: HTMLButtonElement, menu: HTMLElement, signal: AbortSignal,
) {
  if (signal.aborted || select.multiple || select.size > 1) return
  const panel = choicePanel(button, menu, signal)
  const label = select.labels?.[0]
  const target = label?.getAttribute('for')
  if (label && button.id) label.htmlFor = button.id
  button.hidden = false
  let rows: RegionRow[] = []
  const enabled = () => rows.filter(row => available(select, row)).map(row => row.button)
  function sync() {
    if (signal.aborted) return
    const value = select.selectedOptions[0]?.label ?? ''
    const name = select.getAttribute('aria-label')
    button.querySelector('span')!.textContent = value
    if (name) button.setAttribute('aria-label', name + '，' + value)
    if (panel.visible() && menu.contains(document.activeElement)) leave()
    else panel.close()
    rows = []
  }
  function open() {
    if (select.matches(':disabled') || panel.visible()) return
    rows = regionRows(select, menu)
    const active = enabled()
    if (!active.length) return
    panel.open()
    const target = active.find(row => row.getAttribute('aria-checked') === 'true') ?? active[0]
    target?.focus({ preventScroll: true })
    if (target && panel.visible()) revealChoice(menu, target)
  }
  function leave() {
    button.focus({ preventScroll: true })
    panel.close()
  }
  bindValue(select, button, signal, sync)
  listen(signal, button, 'click', () => panel.visible() ? leave() : open())
  listen(signal, button, 'keydown', event => {
    if (event.key !== 'ArrowUp' && event.key !== 'ArrowDown') return
    event.preventDefault()
    open()
  })
  listen(signal, menu, 'keydown', event => menuKeys(event, enabled(), leave))
  listen(signal, menu, 'click', event => {
    const row = rows.find(item => item.button === event.target)
    if (!row || !panel.visible() || select.matches(':disabled')) return
    leave()
    if (!signal.aborted && rows.includes(row)) choose(select, rows, row)
  })
  signal.addEventListener('abort', () => {
    if (label && button.id) {
      if (target == null) label.removeAttribute('for')
      else label.htmlFor = target
    }
    button.hidden = true
  }, { once: true })
}
