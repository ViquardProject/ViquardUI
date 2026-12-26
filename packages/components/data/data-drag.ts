import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { moveRows } from '../../dom/rows.js'
import { intent } from '../../core/adjust.js'
import { dragPercent, dropIndex } from '../../core/data.js'
import { listen } from './data-events.js'
import { edgeScroll, reorderGap, pinGrip, rowPosition } from './data-sort.js'

interface Preview {
  show: (position: number) => void
  coalesced?: boolean
  rebase?: (position: number) => boolean
  cancel: () => void
  commit: (position: number) => void
}

// 只在抓取期间监听文档。帧回调只能画预览，最终提交直接使用抬起坐标。
function bindDrag(
  handle: HTMLElement, signal: AbortSignal, horizontal: boolean,
  begin: (position: number) => Preview | undefined,
): () => void {
  const axis = horizontal ? 'clientX' : 'clientY'
  const cross = horizontal ? 'clientY' : 'clientX'
  let cancel: (() => void) | undefined
  listen(signal, handle, 'pointerdown', down => {
    if (down.button || !down.isPrimary || cancel || !handle.setPointerCapture) return
    const preview = begin(down[axis])
    if (!preview) return
    const id = down.pointerId
    const scope = new AbortController()
    let locked = false
    let last = down[axis]
    let frame: number | undefined
    function finish(release?: PointerEvent): void {
      if (scope.signal.aborted) return
      scope.abort()
      cancel = undefined
      if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id)
      if (frame !== undefined) cancelFrame(frame)
      if (release && locked && handle.isConnected) preview?.commit(release[axis])
      else preview?.cancel()
    }
    cancel = () => finish()
    function sample(event: PointerEvent): void {
      if (id !== event.pointerId) return
      last = event[axis]
      if (!locked) {
        const decision = intent(last - down[axis], event[cross] - down[cross], down.pointerType === 'touch')
        if (decision === 'cancel') return finish()
        locked = decision === 'drag'
        if (locked && event.type !== 'pointerup') {
          try { handle.setPointerCapture(id) } catch { return finish() }
        }
      }
      if (event.type === 'pointerup') return finish(event)
      if (locked && preview?.coalesced) return preview.show(last)
      if (locked && frame === undefined) frame = requestFrame(() => {
        frame = undefined
        preview?.show(last)
      })
    }
    listen(scope.signal, document, 'pointermove', sample)
    listen(scope.signal, document, 'pointerup', sample)
    for (const type of ['pointercancel', 'lostpointercapture'] as const) {
      listen(scope.signal, document, type, event => { if (id === event.pointerId) finish() })
    }
    listen(scope.signal, window, 'scroll', () => {
      if (!locked || !preview.rebase?.(last)) finish()
    })
    connectCancellation(scope.signal, cancel)
  })
  const stop = () => cancel?.()
  signal.addEventListener('abort', stop, { once: true })
  return stop
}

function connectCancellation(signal: AbortSignal, cancel: () => void): void {
  listen(signal, document, 'keydown', event => {
    if (event.key === 'Escape' || event.key === 'Tab') cancel()
  })
  listen(signal, document, 'visibilitychange', cancel)
  listen(signal, window, 'blur', cancel)
  listen(signal, window, 'pagehide', cancel)
  listen(signal, window, 'resize', cancel)
}

interface Divider {
  handle: HTMLElement
  region: HTMLElement
  min: number
  max: number
  initial: number
  apply: (value: number) => void
}

// 两栏的中点都移动边界位移的一半。只伸缩空底板，文字和图标保持原始比例。
function splitPreview(region: HTMLElement) {
  if (!region.classList.contains('vq-split')) return
  const panes = region.querySelectorAll<HTMLElement>(':scope > div')
  if (panes.length !== 2) return
  const first = panes[0]!, last = panes[1]!
  const left = first.getBoundingClientRect().width
  const right = last.getBoundingClientRect().width
  if (!left || !right) return
  return {
    update(offset: number, direction: number) {
      region.style.setProperty('--vq-split-shift', offset / 2 + 'px')
      first.style.setProperty('--vq-pane-scale', String(1 + direction * offset / left))
      last.style.setProperty('--vq-pane-scale', String(1 - direction * offset / right))
    },
    clear() {
      region.style.removeProperty('--vq-split-shift')
      first.style.removeProperty('--vq-pane-scale')
      last.style.removeProperty('--vq-pane-scale')
    },
  }
}

export function bindDivider(config: Divider, signal: AbortSignal): (value: number) => void {
  const { handle, region, min, max, initial, apply } = config
  if (![min, max, initial].every(Number.isFinite) || initial < min || initial > max || min < 0 || max > 100) {
    throw new RangeError('Invalid divider bounds')
  }
  const direction = () => getComputedStyle(region).direction === 'rtl' ? -1 : 1
  let current = initial
  let preview: ReturnType<typeof splitPreview>
  function clear(): void {
    preview?.clear()
    preview = undefined
    handle.style.removeProperty('--vq-drag-offset')
    handle.removeAttribute('data-dragging')
  }
  function set(value: number): void {
    if (!Number.isFinite(value) || signal.aborted) return
    cancel()
    clear()
    current = Math.max(min, Math.min(max, value))
    handle.setAttribute('aria-valuenow', String(current))
    handle.setAttribute('aria-valuetext', current + '%')
    apply(current)
  }
  const cancel = bindDrag(handle, signal, true, start => {
    const length = region.getBoundingClientRect().width * direction()
    if (!length) return
    preview = splitPreview(region)
    const project = (x: number) => dragPercent(current, start, x, length, min, max)
    return {
      show: x => {
        const offset = (project(x) - current) * length / 100
        preview?.update(offset, Math.sign(length))
        handle.style.setProperty('--vq-drag-offset', offset + 'px')
        handle.setAttribute('data-dragging', '')
      },
      cancel: clear,
      commit: x => set(project(x)),
    }
  })
  listen(signal, handle, 'keydown', event => {
    if (event.key === 'Home') set(min)
    else if (event.key === 'End') set(max)
    else if (event.key === 'ArrowLeft') set(current - direction() * 5)
    else if (event.key === 'ArrowRight') set(current + direction() * 5)
    else if (event.key === 'Enter') set(initial)
    else return
    event.preventDefault()
  })
  handle.setAttribute('aria-valuemin', String(min))
  handle.setAttribute('aria-valuemax', String(max))
  set(initial)
  return set
}

interface Reorder {
  list: HTMLElement
  /** Nearest scroll region for long lists. Title swipes never invoke scrolling. */
  viewport?: HTMLElement
  announce: (item: HTMLElement, position: number) => void
}

// Measure only the affected rows, once at drop. The committed DOM order,
// focus and announcement are independent of the short settling transition.
function reorderRows(list: HTMLElement, rows: HTMLElement[], from: number, to: number, view?: HTMLElement): void {
  const row = rows[from]!, target = rows[to]!
  // On long jumps the neighbours already occupy their final slots. Invert
  // just the lifted row, including any scroll needed to reveal the new slot.
  const moving = view && Math.abs(to - from) >= 8 ? [row] : rows.slice(Math.min(from,to), Math.max(from,to)+1)
  moveRows(moving, () => {
    for (const item of moving) item.style.removeProperty('--vq-row-shift')
    list.insertBefore(row, to < from ? target : target.nextSibling)
    if (view) revealMoved(row, view)
  }, row)
}

function updateEnds(items: HTMLElement[], previous?: HTMLElement[]): void {
  const first = items[0], last = items[items.length - 1]
  const changed = previous ? new Set([previous[0], previous[previous.length - 1], first, last]) : items
  for (const item of changed) {
    item?.querySelector('[data-up]')?.setAttribute('aria-disabled', String(item === first))
    item?.querySelector('[data-down]')?.setAttribute('aria-disabled', String(item === last))
  }
}

export function bindReorder({ list, viewport, announce }: Reorder, signal: AbortSignal): void {
  const rows = () => Array.from(list.querySelectorAll<HTMLElement>('[data-item]'))
  const handles = new Set<() => void>()
  function move(item: HTMLElement, from: number, to: number): void {
    handles.forEach(stop => stop())
    const items = rows()
    if (!items[to] || items[from] !== item || from === to) {
      item.style.removeProperty('--vq-row-shift')
      return
    }
    const focused = document.activeElement
    reorderRows(list, items, from, to, viewport)
    updateEnds(rows(), items)
    if (focused instanceof HTMLElement && item.contains(focused)) focused.focus({ preventScroll: true })
    announce(item, to + 1)
  }
  rows().forEach(item => {
    const handle = item.querySelector<HTMLElement>('[data-grip]')
    if (!handle) return
    handles.add(bindDrag(handle, signal, false, start => {
      handles.forEach(stop => stop())
      const items = rows()
      const from = items.indexOf(item)
      const moving = !list.getAnimations || list.getAnimations({subtree:true}).length > 0
      const positions = items.map(row => rowPosition(row, moving))
      const centers = positions.map(entry => entry.center)
      const { center, offset, height } = positions[from]!
      const min = centers[0]! - center, max = centers[centers.length - 1]! - center
      const travel = (point: number) => Math.min(max, Math.max(min, offset + point - start))
      const preview = rowPreview(items, from, point => dropIndex(centers, center + offset + point - start, from),
        to => {
          if (viewport && items.some((row, i) => row !== list.children[i])) item.style.removeProperty('--vq-row-shift')
          else move(item, from, to)
        }, travel, height, !!viewport)
      if (!viewport) return preview
      const pin = positions.every(p => p.height === height)
        ? pinGrip(viewport, item, start - center - offset + height / 2, height, travel) : undefined
      return edgeScroll(viewport, item, preview, pin)
    }))
    const title = item.querySelector<HTMLElement>('[data-name]')
    if (title) handles.add(bindDrag(title, signal, true, start => {
      const items = rows()
      const from = items.indexOf(item)
      return swipePreview(title, start, items, from, to => move(item, from, to))
    }))
    listen(signal, item, 'click', event => {
      if (!(event.target instanceof Element)) return
      const button = event.target.closest('[data-up],[data-down]')
      if (!button || button.getAttribute('aria-disabled') === 'true') return
      const index = rows().indexOf(item)
      move(item, index, index + (button.hasAttribute('data-up') ? -1 : 1))
    })
  })
  updateEnds(rows())
}

function revealMoved(item: HTMLElement, view: HTMLElement) {
  const box = view.getBoundingClientRect()
  const { center, height } = rowPosition(item)
  if (center - height / 2 < box.top) view.scrollTop += center - height / 2 - box.top
  else if (center + height / 2 > box.bottom) view.scrollTop += center + height / 2 - box.bottom
}

// 仅在标题内横滑。沿原生滚动轴的手势留给页面，未跨过一个触控目标的宽度则回退。
function swipePreview(
  title: HTMLElement, start: number, items: HTMLElement[], from: number,
  commit: (to: number) => void,
): Preview {
  const target = (x: number) => {
    const offset = x - start
    if (offset >= 44 && from < items.length - 1) return from + 1
    if (offset <= -44 && from > 0) return from - 1
    return from
  }
  const preview = rowPreview(items, from, target, commit)
  return {
    show: x => {
      preview.show(x)
      title.style.setProperty('--vq-swipe', Math.max(-12, Math.min(12, (x - start) / 4)) + 'px')
    },
    cancel: () => {
      title.style.removeProperty('--vq-swipe')
      preview.cancel()
    },
    commit: x => {
      title.style.removeProperty('--vq-swipe')
      preview.commit(x)
    },
  }
}

function rowPreview(
  items: HTMLElement[], from: number, project: (position: number) => number, commit: (to: number) => void,
  offset?: (position: number) => number, height = 0, scrolling = false,
): Preview {
  let target = from
  const gap = scrolling ? reorderGap(items, from, height) : undefined
  const row = items[from]!
  function shiftNeighbors(to: number, clear: boolean) {
    if (gap || !height || Math.abs(to - from) >= 8) return
    const direction = Math.sign(to - from)
    for (let i = to; i !== from; i -= direction) {
      const style = items[i]!.style
      if (clear) style.removeProperty('--vq-row-shift')
      else style.setProperty('--vq-row-shift', -direction * height + 'px')
    }
  }
  const reset = () => {
    shiftNeighbors(target, true)
    items[from]?.removeAttribute('data-dragging')
    items[target]?.removeAttribute('data-drop')
  }
  return {
    show: position => {
      const next = project(position)
      if (!row.hasAttribute('data-dragging')) row.setAttribute('data-dragging', '')
      if (offset && !row.hasAttribute('data-vq-pinned')) row.style.setProperty('--vq-row-shift', offset(position) + 'px')
      if (next === target) return
      shiftNeighbors(target, true)
      items[target]?.removeAttribute('data-drop')
      target = next
      gap?.move(target)
      shiftNeighbors(target, false)
      if (target !== from && (gap || !height || Math.abs(target - from) >= 8)) {
        items[target]?.setAttribute('data-drop', target < from ? 'before' : 'after')
      }
    },
    cancel: () => {
      const restore = () => { reset(); row.style.removeProperty('--vq-row-shift') }
      if (gap) gap.end(restore)
      else restore()
    },
    commit: position => {
      const apply = () => { reset(); commit(project(position)) }
      if (gap) gap.end(apply)
      else apply()
    },
  }
}
