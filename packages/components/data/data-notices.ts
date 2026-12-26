import { motionAllowed, watchMotion } from '../../dom/preferences.js'
import { motion } from '../../tokens/index.js'
import { listen } from './data-events.js'

function deadline(status: HTMLElement, signal: AbortSignal, expire: () => void) {
  let timer = 0, left = 0, started = 0, hovering = false
  function pause() {
    if (!timer) return
    clearTimeout(timer)
    timer = 0
    left = Math.max(1, left - (performance.now() - started))
  }
  function update() {
    if (document.hidden || hovering || status.contains(document.activeElement)) return pause()
    if (timer || !left || signal.aborted) return
    started = performance.now()
    timer = window.setTimeout(() => {
      left = timer = 0
      expire()
    }, left)
  }
  listen(signal, status, 'pointerenter', e => { if (e.pointerType !== 'touch') { hovering = true; update() } })
  listen(signal, status, 'pointerleave', () => { hovering = false; update() })
  listen(signal, status, 'focusin', update)
  listen(signal, status, 'focusout', () => queueMicrotask(update))
  listen(signal, document, 'visibilitychange', update)
  signal.addEventListener('abort', pause, { once: true })
  return (duration: number) => {
    pause()
    left = duration
    update()
  }
}

// Short movement on the status surface, independent of the task or selection.
function reveal(node: HTMLElement, enter: boolean, done: () => void) {
  if (!node.animate || !motionAllowed()) {
    done()
    return
  }
  const shown = { opacity: 1, transform: 'translateY(0)' }
  const hidden = { opacity: 0, transform: 'translateY(6px)' }
  const effect = node.animate(enter ? [hidden, shown] : [shown, hidden], {
    duration: enter ? motion.present.ms : motion.fade.ms,
    easing: 'cubic-bezier(.2,.76,.27,1)'
  })
  watchMotion(effect)
  effect.onfinish = done
  return effect
}

/** Only for informational notices. Keep actions and critical errors in a
 * persistent recovery banner. Repeated pending keys keep their queue order. */
export function bindNotices(status: HTMLElement, signal: AbortSignal, duration = 3600) {
  const queue = new Map<string, string>()
  const tab = status.getAttribute('tabindex')
  let active: string | undefined, motion: Animation | undefined
  const reset = deadline(status, signal, () => {
    active = undefined
    motion?.cancel()
    motion = reveal(status, false, next)
  })
  function next() {
    if (signal.aborted) return
    motion = undefined
    const item = queue.entries().next().value
    if (tab !== null) status.tabIndex = item ? 0 : -1
    if (!item) {
      status.textContent = ''
      return
    }
    active = item[0]
    queue.delete(active)
    status.textContent = item[1]
    motion = reveal(status, true, () => { motion = undefined })
    reset(duration)
  }
  signal.addEventListener('abort', () => {
    motion?.cancel()
    queue.clear()
    status.textContent = ''
    if (tab !== null) status.setAttribute('tabindex', tab)
  }, { once: true })
  return (key: string, message: string) => {
    if (signal.aborted || !message) return
    if (active === key) {
      if (status.textContent !== message) {
        status.textContent = message
        reset(duration)
      }
      return
    }
    queue.set(key, message)
    if (active === undefined && !motion) next()
  }
}
