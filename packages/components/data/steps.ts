import { motionPlan } from '../../dom/transitions.js'
import { motionAllowed, watchMotion } from '../../dom/preferences.js'
import { revealCurve, seatCurve } from '../../tokens/timing.js'

export interface StepsView {
  root: HTMLElement
  /** Zero-based. All preceding steps are complete on mount. */
  index: number
  /** Called on mount and after each change, before any decorative motion. */
  change: (index: number) => void
}

// Only the ring moves. Text, buttons and focus always occupy their final
// positions. A reversal samples the current, possibly interrupted, ring.
function indicator(root: HTMLElement, signal: AbortSignal) {
  let live: Animation | undefined
  const stop = () => { live?.cancel(); live = undefined }
  const size = typeof ResizeObserver === 'function' ? new ResizeObserver(stop) : undefined
  size?.observe(root)
  signal.addEventListener('abort', () => { size?.disconnect(); stop() }, {once:true})
  return (before: HTMLButtonElement, after: HTMLButtonElement, commit: () => void) => {
    const source = before.querySelector('.vq-steps-ring')
    const target = after.querySelector('.vq-steps-ring')
    const from = source && target?.animate && motionAllowed() ? source.getBoundingClientRect() : null
    stop()
    commit()
    if (!from || !target || signal.aborted || !target.isConnected) return
    const to = target.getBoundingClientRect()
    const {mode,duration} = motionPlan('selection', from, to, root.getBoundingClientRect())
    if (mode === 'still') return
    const frames = mode === 'move'
      ? [{translate:(from.x-to.x) + 'px ' + (from.y-to.y) + 'px'}, {translate:'0 0'}]
      : [{opacity:0}, {opacity:1}]
    const animation = target.animate(frames, {duration, easing:mode === 'move' ? seatCurve : revealCurve})
    live = animation
    animation.id = 'vq-steps'
    const done = () => { if (live === animation) live = undefined }
    void animation.finished.then(done,done)
    watchMotion(animation)
  }
}

function paint(button: HTMLButtonElement, position: number, current: number, reached: number) {
  const active = position === current
  button.dataset.stepState = active ? 'current' : position < reached ? 'complete' : 'upcoming'
  button.toggleAttribute('data-past', position < current)
  if (active) button.setAttribute('aria-current', 'step')
  else button.removeAttribute('aria-current')
  button.setAttribute('aria-disabled', String(position > reached))
  button.tabIndex = active ? 0 : -1
}

function destination(event: KeyboardEvent, index: number, reached: number, button: HTMLButtonElement) {
  switch (event.key) {
    case 'Home': return 0
    case 'End': return reached
    case 'ArrowUp': return index - 1
    case 'ArrowDown': return index + 1
    case 'ArrowLeft':
    case 'ArrowRight': {
      const rtl = getComputedStyle(button).direction === 'rtl'
      return index + ((event.key === 'ArrowLeft') === rtl ? 1 : -1)
    }
    default: return undefined
  }
}

/** Bind ordered button[data-step] elements plus previous and next controls.
 * Only Next unlocks a new step. Revisit any reached step without losing progress. */
export function bindSteps(view: StepsView, signal: AbortSignal) {
  if (signal.aborted) return
  const { root, change } = view
  const steps = [...root.querySelectorAll<HTMLButtonElement>('button[data-step]')]
  const previous = root.querySelector<HTMLButtonElement>('button[data-step-prev]')
  const next = root.querySelector<HTMLButtonElement>('button[data-step-next]')
  let index = view.index, reached = index, updating = false
  if (!Number.isInteger(index) || !steps[index]) throw new RangeError('Invalid step index')
  if (!previous || !next) throw new TypeError('Missing step controls')
  const move = indicator(root, signal)
  const render = () => {
    steps.forEach((button, i) => paint(button, i, index, reached))
    previous.setAttribute('aria-disabled', String(index === 0))
    next.setAttribute('aria-disabled', String(index === steps.length - 1))
    change(index)
  }
  function visit(target: number, advance = false, focus = false) {
    const button = steps[target]
    if (signal.aborted || updating || !button || target === index || button.matches(':disabled')) return
    if (target > reached && !advance) return
    updating = true
    try {
      move(steps[index]!, button, () => {
        index = target
        reached = Math.max(reached, index)
        render()
        if (focus && !signal.aborted) button.focus()
      })
    } finally {
      updating = false
    }
  }
  previous.addEventListener('click', () => { if (!previous.matches(':disabled')) visit(index - 1) }, {signal})
  next.addEventListener('click', () => { if (!next.matches(':disabled')) visit(index + 1, true) }, {signal})
  steps.forEach((button, i) => {
    button.addEventListener('click', () => visit(i), {signal})
    button.addEventListener('keydown', event => {
      if (event.defaultPrevented || event.isComposing || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      const target = destination(event, i, reached, button)
      if (target === undefined) return
      event.preventDefault()
      visit(target, false, true)
    }, {signal})
  })
  render()
}
