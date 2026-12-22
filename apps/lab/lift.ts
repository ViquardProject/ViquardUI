import { motionAllowed, watchPreferences } from '../../packages/dom/preferences.js'
import { requestFrame, cancelFrame } from '../../packages/dom/scheduler.js'
import { spring } from '../../packages/core/adjust-motion.js'
import { motion } from '../../packages/tokens/index.js'
import type { Snapshot } from './bridge.js'

// The specimen is persistent glass. Contact changes the focal strength,
// independently of pointer speed. A steady press never keeps a loop running.
export function lift(scene: Snapshot, signal: AbortSignal, update: () => void) {
  const host = scene.host
  let frame = 0, time = 0, v = 0, target = 0, x = 0
  function render(now: number) {
    frame = 0
    const { omega, damping } = target ? motion.lift : motion.settle
    const result = spring(x, v, target, Math.max(0, now - time), omega, damping)
    time = Math.max(now, time)
    x = result.x
    v = result.v
    if (Math.abs(x - target) < .001 && Math.abs(v) < .04) {
      x = target
      v = 0
      host.removeAttribute('data-lifting')
    } else frame = requestFrame(render)
    const next = Math.min(1, Math.max(0, x))
    if (next === scene.lift && host.style.getPropertyValue('--lab-lift')) return
    scene.lift = next
    host.style.setProperty('--lab-lift', String(scene.lift))
    update()
  }
  function set(active: boolean) {
    const next = Number(active && motionAllowed())
    if (target === next) return
    target = next
    host.setAttribute('data-lifting','')
    if (!frame) {
      time = performance.now()
      frame = requestFrame(render)
    }
  }
  function reset() {
    cancelFrame(frame)
    host.removeAttribute('data-lifting')
    frame = v = x = target = 0
    if (!scene.lift || signal.aborted) return
    scene.lift = 0
    host.style.removeProperty('--lab-lift')
    update()
  }
  host.addEventListener('pointerdown', e => {
    if (e.isPrimary && !e.button) set(true)
  }, { signal })
  for (const name of ['lostpointercapture', 'pointercancel', 'pointerup'] as const) {
    host.addEventListener(name, e => { if (e.isPrimary) set(false) }, { signal })
  }
  host.addEventListener('keydown', e => {
    if (e.key.startsWith('Arrow') || e.key === ' ') set(true)
    if (e.key === 'Escape') set(false)
  }, { signal })
  host.addEventListener('keyup', () => set(false), { signal })
  host.addEventListener('blur', () => set(false), { signal })
  window.addEventListener('blur', reset, { signal })
  watchPreferences(() => { if (!motionAllowed()) reset() },signal)
  signal.addEventListener('abort', reset, { once: true })
}
