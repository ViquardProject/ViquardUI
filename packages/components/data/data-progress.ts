import { listen } from './data-events.js'

export interface ProgressView {
  region: HTMLElement
  meter: HTMLProgressElement
  count?: HTMLElement
  skeleton?: HTMLElement
}

// Only an unknown total needs a moving indicator. No animation or frame
// loop is left running while the task is off screen or the tab is hidden.
function indicator(region: HTMLElement, signal: AbortSignal) {
  let visible = false, waiting = false
  const update = () => region.toggleAttribute('data-waiting', waiting && visible && !document.hidden)
  const observer = typeof IntersectionObserver === 'undefined' ? null : new IntersectionObserver(entries => {
    visible = !!entries.at(-1)?.isIntersecting
    update()
  })
  listen(signal, document, 'visibilitychange', update)
  return (active: boolean) => {
    if (waiting === active) return
    waiting = active
    visible = false
    if (active) observer?.observe(region)
    else observer?.disconnect()
    update()
  }
}

/** A handle belongs to exactly one run. A late callback cannot complete
 * another run, even if the user has already selected the same item again. */
export function bindProgress(view: ProgressView, signal: AbortSignal) {
  const { region, meter, count, skeleton } = view
  const pending = indicator(region, signal)
  let current: AbortController | undefined
  skeleton?.setAttribute('aria-hidden', 'true')
  if (skeleton) skeleton.hidden = true
  region.setAttribute('aria-busy', 'false')
  function stop(task: AbortController | undefined): boolean {
    if (!task || current !== task) return false
    current = undefined
    pending(false)
    region.style.removeProperty('--vq-unfilled')
    if (skeleton) skeleton.hidden = true
    region.setAttribute('aria-busy', 'false')
    task.abort()
    return true
  }
  const cancel = () => stop(current)
  if (!signal.aborted) signal.addEventListener('abort', cancel, { once: true })
  function start(showSkeleton = true) {
    if (signal.aborted || current) return
    const task = current = new AbortController()
    region.setAttribute('aria-busy', 'true')
    meter.removeAttribute('value')
    if (count) count.textContent = ''
    if (skeleton) skeleton.hidden = !showSkeleton
    pending(true)
    function report(done: number, total: number) {
      if (current !== task || !Number.isFinite(total) || !Number.isFinite(done) ||
        total <= 0 || done < 0 || done > total) return false
      pending(false)
      meter.max = total
      meter.value = done
      region.style.setProperty('--vq-unfilled', (done / total - 1) * 100 + '%')
      if (count) count.textContent = done + ' / ' + total
      return true
    }
    return { signal: task.signal, report, finish: () => stop(task) }
  }
  return { start, cancel, get busy() { return !!current } }
}
