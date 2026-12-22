import type { menuMotion, MenuPoint } from './nav-menu.js'
import { alignDestinations, parentPreview } from './nav-menu-trail.js'

export interface Anchor {
  readonly isOpen: () => boolean
  readonly open: (point?: MenuPoint) => void
  readonly close: (restore?: boolean) => void
  readonly place: () => void
}

function searchByKey(items: HTMLElement[], key: string, index: number, prefix: string): HTMLElement | undefined {
  if (key === 'Home') return items[0]
  if (key === 'End') return items[items.length - 1]
  if (key === 'ArrowDown') return items[(index + 1) % items.length]
  if (key === 'ArrowUp') return items[(index + items.length - 1) % items.length]
  if (!prefix) return undefined
  for (let i = 1; i <= items.length; i++) {
    const item = items[(index + i) % items.length]!
    if ((item.textContent || '').trim().toLowerCase().startsWith(prefix)) return item
  }
  return undefined
}

function focusCommand(panel: HTMLElement, item?: HTMLElement) {
  if (!item) return
  item.focus({ preventScroll: true })
  // Keep the page anchored even in a short landscape viewport.
  if (item.offsetTop < panel.scrollTop) panel.scrollTop = item.offsetTop
  const tail = item.offsetTop + item.offsetHeight - panel.clientHeight
  if (tail > panel.scrollTop) panel.scrollTop = tail
}

interface ReturnPoint {
  readonly level: string
  readonly title: string
  readonly item: HTMLElement
  readonly scroll: number
  readonly previous: readonly HTMLElement[]
}

function directory(panel: HTMLElement, layer: Anchor, motion: ReturnType<typeof menuMotion>) {
  const root = panel.getAttribute('aria-label') || ''
  const history: ReturnPoint[] = []
  let level = ''
  const commands = () => Array.from(panel.querySelectorAll<HTMLElement>('[role="menuitem"]'))
  const enabled = (item: HTMLElement) => !item.matches(':disabled,[aria-disabled="true"]')
  const { columns, trail } = motion
  const items = () => commands().filter(item => item.parentElement === columns.current() && !item.hidden && enabled(item))
  const returning = (item: HTMLElement) => item.hasAttribute('data-back') ||
    item.dataset.branch === '' || history.some(parent => parent.level === item.dataset.branch)

  function show(next: string, title: string, keyboard: boolean, restore?: ReturnPoint, end = false, at?: MenuPoint) {
    const before = motion.current()
    trail.clear()
    if (layer.isOpen() && !keyboard) trail.leave(panel, 'inline', [
      { opacity: 1 }, { opacity: 0, transform: 'translateX(' + (restore ? 9 : -9) + 'px)' },
    ], 110)
    parentPreview(panel, history)
    level = next
    if (title) panel.setAttribute('aria-label', title)
    else panel.removeAttribute('aria-label')
    const rows = commands()
    for (const item of rows) item.hidden = (item.dataset.vqLevel || '') !== level
    alignDestinations(rows)
    if (layer.isOpen()) layer.place()
    else layer.open(at)
    const list = items()
    panel.scrollTop = restore ? restore.scroll : 0
    const first = list.find(item => !returning(item)) || list[0]
    const target = restore && list.includes(restore.item) ? restore.item : end ? list[list.length - 1] : first
    focusCommand(panel, target)
    if (keyboard) motion.stop()
    else motion.reveal(before, restore ? -1 : level ? 1 : 0, at)
  }
  function start(keyboard: boolean, end = false, point?: MenuPoint) {
    columns.start(keyboard)
    history.length = 0
    show('', root, keyboard, undefined, end, point)
    columns.layout()
  }
  function back(keyboard: boolean) {
    if (columns.back()) return true
    const parent = history.pop()
    if (!parent) return false
    show(parent.level, parent.title, keyboard, parent)
    return true
  }
  function enter(item: HTMLElement, keyboard: boolean) {
    if (returning(item)) return back(keyboard)
    if (columns.enter(item)) return true
    const next = item.dataset.branch
    if (!next || level === next || !commands().some(child => child.dataset.vqLevel === next && enabled(child))) return false
    const siblings = items()
    const previous = siblings.slice(0, siblings.indexOf(item))
    history.push({ level, title: panel.getAttribute('aria-label') ?? root, item, scroll: panel.scrollTop, previous })
    show(next, item.getAttribute('aria-label') ?? (item.textContent || '').trim(), keyboard)
    return true
  }
  return { items, start, back, enter, returning }
}

/** 父层与子层共享一个弹层。右键入口可传入相对于视口的坐标。 */
export function bindMenu(trigger: HTMLElement, panel: HTMLElement, signal: AbortSignal,
  action: (key: string) => void, motion: ReturnType<typeof menuMotion>, layer: Anchor): (x: number, y: number) => void {
  const levels = directory(panel, layer, motion)
  let prefix = ''
  let time = 0
  trigger.addEventListener('click', event => {
    prefix = ''
    if (layer.isOpen()) layer.close()
    else levels.start(!event.detail)
  }, { signal })
  trigger.addEventListener('keydown', event => {
    if (event.key !== 'ArrowDown' && event.key !== 'ArrowUp') return
    event.preventDefault()
    prefix = ''
    levels.start(true, event.key === 'ArrowUp')
  }, { signal })
  panel.addEventListener('click', event => {
    const item = event.target instanceof Element ? event.target.closest<HTMLElement>('[role="menuitem"]') : null
    if (!item || item.hidden || item.matches(':disabled,[aria-disabled="true"]')) return
    prefix = ''
    if (item.dataset.branch !== undefined) levels.enter(item, !event.detail)
    else {
      item.setAttribute('data-chosen', '')
      layer.close(true)
      item.removeAttribute('data-chosen')
      action(item.dataset.value || '')
    }
  }, { signal })
  panel.addEventListener('keydown', event => {
    if (event.isComposing || event.metaKey || event.altKey || event.ctrlKey) return
    motion.columns.cancel()
    if (event.key === 'Tab') return layer.close(true)
    const rtl = getComputedStyle(panel).direction === 'rtl'
    if (event.key === 'Escape' || event.key === (rtl ? 'ArrowRight' : 'ArrowLeft')) {
      prefix = ''
      if (levels.back(true)) event.preventDefault()
      return
    }
    const item = event.target instanceof HTMLElement ? event.target : panel
    if (event.key === (rtl ? 'ArrowLeft' : 'ArrowRight') && !levels.returning(item)) {
      prefix = ''
      if (levels.enter(item, true)) event.preventDefault()
      return
    }
    motion.stop()
    const char = event.key.length === 1 && event.key !== ' ' ? event.key.toLowerCase() : ''
    prefix = (event.timeStamp - time < 500 && char && prefix !== char ? prefix : '') + char
    time = event.timeStamp
    const list = levels.items()
    const next = searchByKey(list, event.key, list.indexOf(item), prefix)
    if (next) { event.preventDefault(); focusCommand(motion.columns.current(), next) }
  }, { signal })
  return (x, y) => {
    if (signal.aborted || layer.isOpen()) return
    prefix = ''
    levels.start(false, false, { x, y })
  }
}
