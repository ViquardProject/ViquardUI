import { watchMotion } from '../../dom/preferences.js'
import { menu, revealCurve, seatCurve } from '../../tokens/timing.js'

interface Flight {
  animation: Animation
  from: number
  to: number
  commit: boolean
  ghost: HTMLElement | undefined
}

// A child column borrows its buttons, then returns them on close. Follow the
// slot, not its short-lived popover node, so a returning child can take over
// its own fading surface even when the parent has no id.
const journeys = new WeakMap<HTMLElement, Map<number, Flight>>()

function resume(previous: Flight | undefined, opening: boolean) {
  if (!previous) return opening ? 0 : 1
  const { animation, from, to, ghost } = previous
  const p = animation.effect?.getComputedTiming().progress ?? 1
  animation.cancel()
  ghost?.remove()
  return from + (to - from) * (previous.commit ? Math.max(0, (p - .6) / .4) : p)
}

function branchOffset(panel: HTMLElement) {
  const parent = panel.previousElementSibling
  const menu = parent?.classList.contains('vq-menu-column') ? parent : panel.parentElement
  const row = menu?.querySelector(':scope > [aria-expanded=true]')?.getBoundingClientRect()
  return row && row.top + row.height / 2 - panel.getBoundingClientRect().top
}

// A CSS mask leaves all buttons and the corridor to the next column
// hittable. A clip-path on the popover would discard pointer events along
// the advancing edge. Extend the last ellipse through the shadow as well.
export function aperture(node: HTMLElement, horizontal: boolean, reverse: boolean, anchor?: number) {
  const { offsetWidth: w, offsetHeight: h } = node
  const style = getComputedStyle(node)
  const shadow = style.boxShadow
  const dark = document.documentElement.dataset.theme === 'dark'
  const cross = (horizontal ? h : w) || 1
  const center = Number.isFinite(anchor) ? Math.max(0, Math.min(cross, anchor!)) : cross / 2
  const x = horizontal ? (reverse ? w : 0) : center
  const y = horizontal ? center : (reverse ? h : 0)
  return (phase: number): Keyframe => {
    const near = .56 + (.31 + Math.abs(center / cross - .5)) * phase
    const reach = .39 + 1.18 * phase
    const rx = (horizontal ? reach : near) * w + 58 * phase
    const ry = (horizontal ? near : reach) * h + 58 * phase
    // The advancing lip compresses the projection along its travel axis.
    // Keep the coat and the live rows in place. This is linear in phase
    // so a reversal can use the exact same optical state as the mask.
    const stretch = 1 - phase
    const long = 100 + 14 * stretch, short = 100 + 4 * stretch
    const lens = horizontal ? long + '% ' + short + '%' : short + '% ' + long + '%'
    const light = (reverse ? 1 : -1) * 1.65 * stretch
    const rim = `inset ${horizontal ? light : 0}px ${horizontal ? 0 : light}px 1.2px rgba(255,255,255,${stretch * (dark ? .16 : .74)})`
    return {
      opacity: phase,
      backgroundSize: '100% 100%, ' + lens + ', 100% 100%',
      backgroundPosition: (x / w * 100) + '% ' + (y / h * 100) + '%',
      boxShadow: shadow === 'none' ? rim : shadow + ', ' + rim,
      maskImage: 'radial-gradient(ellipse closest-side,#000 84%,transparent)',
      maskClip: 'no-clip', maskRepeat: 'no-repeat',
      maskPosition: (x - rx) + 'px ' + (y - ry) + 'px',
      maskSize: (rx * 2) + 'px ' + (ry * 2) + 'px'
    }
  }
}

export function desktopFlight(panel: HTMLElement, ghost?: HTMLElement) {
  const side = panel.classList.contains('vq-menu-column')
  const root = side ? panel.parentElement! : panel
  const depth = side ? [...root.querySelectorAll(':scope > .vq-menu-column')].indexOf(panel) + 1 : 0
  const slots = journeys.get(root) ?? new Map<number, Flight>()
  journeys.set(root, slots)
  const from = resume(slots.get(depth), !ghost)
  const to = ghost ? 0 : 1
  const node = ghost ?? panel
  if (ghost) {
    // The departing, inert shell sits outside the live column tree.
    // Keep the same tint and sampler instead of the opaque default fill.
    const css = getComputedStyle(panel)
    ghost.style.backgroundColor = css.backgroundColor
    ghost.style.backdropFilter = css.backdropFilter
    ghost.style.setProperty('--vq-coat', css.getPropertyValue('--vq-coat'))
  }
  const reverse = side ? panel.dataset.vqSpread === 'left' : panel.dataset.side === 'above'
  const pose = aperture(node, side, reverse, side ? branchOffset(panel) : undefined)
  // Keep the measured two-frame acknowledgement on a committed command.
  // Escape and pointer reversals have more room for the edge to fold back.
  const commit = !!ghost && side && !!root.querySelector('[data-chosen]')
  const ms = ghost ? side ? menu.reveal : menu.exit : (side ? menu.column : menu.reveal) * 1.56
  const frames = commit ? [pose(from), { ...pose(from), offset: .6 }, pose(0)] : [pose(from), pose(to)]
  const animation = node.animate(frames, {
    duration: commit ? 33 : ms * Math.sqrt(Math.abs(to - from)),
    easing: commit ? 'linear' : ghost ? seatCurve : revealCurve, fill: ghost ? 'both' : 'none'
  })
  animation.id = 'vq-menu-travel'
  slots.set(depth, { animation, from, to, commit, ghost })
  const done = () => { if (slots.get(depth)?.animation === animation) slots.delete(depth) }
  void animation.finished.then(done, done)
  if (!ghost) watchMotion(animation)
  return animation
}
