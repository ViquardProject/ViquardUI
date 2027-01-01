import { rowTransfer } from './nav-match.js'
import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { folderExit, foldRail, watchRail } from './nav-rail.js'
import { anchorMorph } from '../../dom/morph.js'
import { modalExit, travel, stopSurface } from '../../dom/presence.js'
import { catchPicker, grabSheet, land, rest, type PickerPose } from './nav-picker-motion.js'
import { pickerCommands, placePicker, surface } from './nav-popup.js'

export function modal(trigger: HTMLElement, panel: HTMLDialogElement, signal: AbortSignal): void {
  modalExit(panel, signal)
  trigger.addEventListener('click', () => {
    if (panel.open) return
    panel.returnValue = ''
    anchorMorph(panel,trigger)
    panel.showModal()
    if (panel.classList.contains('vq-nav-confirm')) {
      surface(panel)
      travel(panel,'alert',true)
    }
    trigger.setAttribute('aria-expanded', 'true')
    panel.querySelector<HTMLElement>('[data-safe]')?.focus({ preventScroll: true })
  }, { signal })
  window.addEventListener('resize', () => {
    if (panel.open && panel.classList.contains('vq-nav-confirm')) surface(panel)
  }, { signal })
  panel.addEventListener('close', () => {
    if (panel.open) return
    trigger.setAttribute('aria-expanded', 'false')
    if (trigger.isConnected && !trigger.hidden) trigger.focus({ preventScroll: true })
  }, { signal })
  signal.addEventListener('abort', () => {
    if (panel.open) panel.close()
  }, { once: true })
}

/** 只在打开时读取一次详情位置。离场图层没有可点击或可聚焦的副本。 */
function presentFolders(panel: HTMLDialogElement, trigger: HTMLButtonElement,
  back: HTMLButtonElement | null, signal: AbortSignal): void {
  const detail = trigger.parentElement!
  const departed = panel.querySelector<HTMLElement>('[data-depart]')
  let origin = trigger
  let down = -Infinity
  for (const control of [trigger, back]) {
    if (!control) continue
    control.addEventListener('pointerdown', () => { down = performance.now() }, { signal })
    control.addEventListener('click', event => {
      if (panel.open || control.hidden) return
      origin = control
      if (departed) {
        const box = detail.getBoundingClientRect()
        const lift = control === trigger && event.detail ? Math.max(0, 132 - (performance.now() - down)) : 0
        const scale = lift ? trigger.getBoundingClientRect().width / Math.max(1, trigger.offsetWidth) : 1
        panel.style.setProperty('--vq-file-top', box.top + 'px')
        panel.style.setProperty('--vq-file-width', box.width + 'px')
        panel.style.setProperty('--vq-side-delay', Math.round(lift) + 'ms')
        panel.style.setProperty('--vq-file-lift', String(scale))
        panel.toggleAttribute('data-from-back', control === back)
        departed.dataset.file = detail.querySelector('strong')?.textContent ?? ''
        departed.dataset.label = trigger.textContent ?? ''
      }
      panel.showModal()
      trigger.setAttribute('aria-expanded', 'true')
      panel.querySelector<HTMLElement>('[data-safe]')?.focus({ preventScroll: true })
    }, { signal })
  }
  panel.addEventListener('close', () => {
    if (panel.open) return
    trigger.setAttribute('aria-expanded', 'false')
    if (origin.isConnected && !origin.hidden) origin.focus({ preventScroll: true })
  }, { signal })
  signal.addEventListener('abort', () => { if (panel.open) panel.close() }, { once: true })
}

/** 移动同一棵导航子树，避免两个响应式实例共享焦点和路由。 */
function folderKeys(event: KeyboardEvent) {
  if (!(event.currentTarget instanceof HTMLElement)) return
  if (event.altKey || event.ctrlKey || event.metaKey || !(event.target instanceof HTMLButtonElement)) return
  const items = Array.from(event.currentTarget.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
  const index = items.indexOf(event.target)
  const next: Record<string, number> = { ArrowDown: index + 1, ArrowUp: index - 1, Home: 0, End: items.length - 1 }
  const target = next[event.key]
  if (typeof target !== 'number') return
  event.preventDefault()
  items[(target + items.length) % items.length]?.focus()
}

/** 移动同一棵导航子树，避免两个响应式实例共享焦点和路由。 */
export function drawer(root: HTMLElement, signal: AbortSignal): void {
  const slot = root.querySelector<HTMLElement>('[data-dock]')
  const side = slot?.querySelector('nav')
  const panel = root.querySelector('dialog')
  const trigger = root.querySelector<HTMLButtonElement>('[aria-haspopup="dialog"]')
  const back = root.querySelector<HTMLButtonElement>('[data-back]')
  if (!slot || !side || !panel || !trigger || signal.aborted) return
  const split = slot.parentElement!
  const toggle = root.querySelector<HTMLElement>('[data-fold-rail]')
  const switchRail = toggle && foldRail(slot, toggle, signal)
  const leave = folderExit(panel, signal)
  const move = rowTransfer(signal)
  let scroll = 0
  const adapt = (compact: boolean) => {
    const focused = document.activeElement
    if (compact) scroll = slot.scrollTop
    split.toggleAttribute('data-compact', compact)
    trigger.hidden = !compact
    if (back) back.hidden = !compact
    slot.hidden = compact
    switchRail?.(compact)
    if (compact) {
      const index = panel.querySelector('[data-index]') ?? panel
      index.append(side)
      if (side.contains(focused) || focused === toggle) trigger.focus({ preventScroll: true })
    } else {
      const restoring = panel.open || focused === trigger || focused === back
      if (panel.open) panel.close()
      if (!slot.contains(side)) {
        slot.append(side)
        slot.scrollTop = scroll
      }
      if (slot.inert && (restoring || side.contains(focused))) toggle?.focus({ preventScroll: true })
      else if (focused instanceof HTMLElement && side.contains(focused)) focused.focus({ preventScroll: true })
      else if (restoring) side.querySelector<HTMLElement>('[aria-current]')?.focus({ preventScroll: true })
    }
  }
  presentFolders(panel, trigger, back, signal)
  side.addEventListener('keydown', folderKeys, { signal })
  side.addEventListener('click', event => {
    const button = event.target instanceof Element && event.target.closest('button')
    if (!button || panel.hasAttribute('data-returning')) return
    const last = side.querySelector('[aria-current]')
    move(panel.open ? null : last, button, () => {
      last?.removeAttribute('aria-current')
      button.setAttribute('aria-current', 'page')
    })
    if (panel.open) leave()
  }, { signal })
  watchRail(split, signal, adapt)
  signal.addEventListener('abort', () => {
    if (!slot.contains(side)) slot.append(side)
    split.removeAttribute('data-compact')
    switchRail?.(true)
    slot.hidden = false
    trigger.hidden = true
    trigger.setAttribute('aria-expanded', 'false')
    if (back) back.hidden = true
  }, { once: true })
}

function sheetState(panel: HTMLDialogElement, toggle: HTMLButtonElement, expanded: boolean) {
  panel.toggleAttribute('data-full', expanded)
  toggle.setAttribute('aria-expanded', String(expanded))
  const label = expanded ? toggle.dataset.less : toggle.dataset.more
  if (label && toggle.hasAttribute('aria-label')) toggle.setAttribute('aria-label', label)
  else if (label) toggle.textContent = label
}

export function sheet(root: HTMLElement, signal: AbortSignal): void {
  const panel = root.querySelector('dialog')
  const trigger = root.querySelector<HTMLButtonElement>('[aria-haspopup="dialog"]')
  const handle = panel?.querySelector<HTMLElement>('[data-handle]')
  const toggle = panel?.querySelector<HTMLButtonElement>('[data-expand]')
  if (!panel || !trigger || !handle || !toggle) return
  // Preserve the opening gesture while a sheet is open. A keyboard or
  // trackpad can change the primary pointer during rotation.
  const phone = matchMedia('(max-width: 700px)')
  let touch = false
  const compact = () => phone.matches && touch
  const settle = (expanded: boolean, start: PickerPose) => {
    sheetState(panel, toggle, expanded)
    land(panel, start, expanded)
  }
  const cancel = grabSheet(handle, panel, signal, settle)
  const fit = (initial = false) => {
    if (!panel.open || panel.hasAttribute('data-leaving')) return
    cancel()
    if (!initial && panel.hasAttribute('data-enter')) stopSurface(panel)
    rest(panel)
    if (initial || !compact()) sheetState(panel, toggle, false)
    placePicker(trigger, panel, compact(), initial)
    if (!initial) return
    panel.setAttribute('data-enter', '')
    travel(panel,compact() ? 'sheet' : 'panel',true,() => panel.removeAttribute('data-enter'))
  }
  modal(trigger, panel, signal)
  pickerCommands(panel, signal)
  trigger.addEventListener('click', event => {
    const pointer = 'pointerType' in event && event.pointerType
    touch = pointer === 'touch' || matchMedia('(pointer: coarse)').matches
    fit(true)
  }, { signal })
  toggle.addEventListener('click', () => {
    if (!compact() || !panel.open || panel.hasAttribute('data-leaving')) return
    const start = catchPicker(panel)
    cancel()
    panel.style.removeProperty('--vq-sheet-ease')
    settle(!panel.hasAttribute('data-full'), start)
  }, { signal })
  const resize = () => fit()
  phone.addEventListener('change', resize, { signal })
  window.addEventListener('resize', resize, { signal })
  window.visualViewport?.addEventListener('resize', resize, { signal })
  window.visualViewport?.addEventListener('scroll', resize, { signal })
  // Rotation can queue a page scroll after resize. Keep the open selector and its focus.
  let frame = 0
  document.addEventListener('scroll', () => {
    if (panel.open && !compact() && !frame) frame = requestFrame(() => { frame = 0; fit() })
  }, { signal })
  const stop = () => { cancelFrame(frame); frame = 0; rest(panel) }
  panel.addEventListener('close', () => { if (!panel.open) stop() }, { signal })
  signal.addEventListener('abort', stop, { once: true })
}
