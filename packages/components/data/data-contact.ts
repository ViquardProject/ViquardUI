import { intent } from '../../core/adjust.js'
import { listen } from './data-events.js'

export interface PointerPreview {
  rebase?: (position: number) => boolean
  coalesced?: boolean
  show: (position: number, event:PointerEvent) => void
  cancel: (release?:PointerEvent) => void
  commit: (position: number) => void
}

// 只在抓取期间监听文档。指针事件同步更新预览，最终提交直接使用抬起坐标。
export function bindDrag(
  handle: HTMLElement, signal: AbortSignal, horizontal: boolean,
  begin: (position: number, event:PointerEvent) => PointerPreview | undefined,
): () => void {
  const axis = horizontal ? 'clientX' : 'clientY'
  const cross = horizontal ? 'clientY' : 'clientX'
  let cancel: (() => void) | undefined
  listen(signal, handle, 'pointerdown', down => {
    if (down.button || !down.isPrimary || cancel || !handle.setPointerCapture) return
    const preview = begin(down[axis],down)
    if (!preview) return
    const id = down.pointerId
    const scope = new AbortController()
    let locked = false
    let last = down
    function finish(release?: PointerEvent): void {
      if (scope.signal.aborted) return
      scope.abort()
      cancel = undefined
      if (handle.hasPointerCapture(id)) handle.releasePointerCapture(id)
      if (release && locked && handle.isConnected) preview?.commit(release[axis])
      else preview?.cancel(release)
    }
    cancel = () => finish()
    function sample(event: PointerEvent): void {
      if (id !== event.pointerId) return
      last = event
      if (!locked) {
        const decision = intent(last[axis] - down[axis], event[cross] - down[cross], down.pointerType === 'touch')
        if (decision === 'cancel') return finish()
        locked = decision === 'drag'
        if (locked && event.type !== 'pointerup') {
          try { handle.setPointerCapture(id) } catch { return finish() }
        }
      }
      if (event.type === 'pointerup') return finish(event)
      if (locked) preview?.show(last[axis],last)
    }
    listen(scope.signal, document, 'pointermove', sample)
    listen(scope.signal, document, 'pointerup', sample)
    for (const type of ['pointercancel', 'lostpointercapture'] as const) {
      listen(scope.signal, document, type, event => { if (id === event.pointerId) finish() })
    }
    connectCancellation(scope.signal, cancel, handle, down.clientY, ()=>locked && !!preview.rebase?.(last[axis]))
  })
  const stop = () => cancel?.()
  signal.addEventListener('abort', stop, { once: true })
  return stop
}

function connectCancellation(signal: AbortSignal, cancel: () => void, handle: HTMLElement, grabY: number, rebase: () => boolean): void {
  listen(signal, document, 'keydown', event => {
    if (event.key === 'Escape' || event.key === 'Tab') cancel()
  })
  listen(signal, document, 'visibilitychange', cancel)
  listen(signal, window, 'blur', cancel)
  listen(signal, window, 'pagehide', cancel)
  listen(signal, window, 'resize', cancel)
  // A preference change can move content above the divider. The horizontal
  // drag stays valid while the grab point still crosses the same track.
  const anchor=handle.matches('[role=separator]') ? handle.getBoundingClientRect() : null
  listen(signal, window, 'scroll', () => {
    if (rebase()) return
    if (anchor && handle.isConnected) {
      const rect=handle.getBoundingClientRect()
      if (Math.abs(anchor.left - rect.left) < 1 && anchor.width === rect.width &&
          grabY >= rect.top && grabY <= rect.bottom) return
    }
    cancel()
  })
}
