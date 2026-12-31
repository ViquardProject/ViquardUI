import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

// All seeks and handoffs occur in one task. Do not let a delayed rAF
// masquerade as a jump in the shell's position or material.
export function menuFrames({ touch, id = 'vq-file' }) {
  const trigger = document.querySelector('[aria-controls="' + id + '"]')
  const panel = document.getElementById(id)
  const click = () => trigger.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
  const read = (progress, closing = false) => {
    const live = closing ? document.querySelector('.vq-menu-after') : panel.querySelector('.vq-menu-outline') ?? panel
    const motion = live.getAnimations().find(a => !a.animationName && !a.transitionProperty)
    const time = progress * motion.effect.getTiming().duration
    const owner = closing ? live : panel
    for (const a of [...owner.getAnimations({ subtree: true }), ...trigger.getAnimations()]) {
      if (a.transitionProperty) continue
      a.pause()
      a.currentTime = time
    }
    const css = getComputedStyle(live)
    const { x, y, width, height } = live.getBoundingClientRect()
    const label = owner.querySelector(closing ? '.vq-menu-ink' : 'button:not([hidden])')
    // CSS keeps the RGB of a transparent fill, while animated colors
    // round-trip through premultiplied alpha and can lose those channels.
    const tint = /^rgba\(\d+, \d+, \d+, 0\)$/.test(css.backgroundColor) ? 'transparent' : css.backgroundColor
    return { box: [x, y, width, height], opacity: +css.opacity, tint,
      source: +getComputedStyle(trigger).opacity, ink: +getComputedStyle(label).opacity, size: css.backgroundSize, sampler: css.backdropFilter,
      rim: css.boxShadow }
  }
  trigger.scrollIntoView({ behavior: 'instant', block: 'center' })
  click()
  const frames = Array.from({ length: 21 }, (_, i) => read(i / 20.1))
  const turns = [], returns = []
  for (const fraction of [.27, .64, .83]) {
    const before = read(.35)
    click()
    turns.push([before, read(0, true)])
    const closing = read(fraction, true)
    click()
    turns.push([closing, read(0)])
    if (touch) {
      const { x, y, width, height } = panel.getBoundingClientRect()
      returns.push([closing.box, read(.68).box, [x, y, width, height]])
    }
  }
  click()
  return { touch, turns, frames, returns }
}

export function inspect({ touch, turns, frames, returns }) {
  for (const [start, sample, end] of returns) {
    assert(sample.every((v,i) => v >= Math.min(start[i],end[i]) - .1 && v <= Math.max(start[i],end[i]) + .1),
      'Reopening a moving menu must not repeat the initial overshoot')
  }
  for (const [a, b] of turns) {
    assert(a.box.every((value, i) => Math.abs(value - b.box[i]) < .1), JSON.stringify([a.box, b.box]))
    assert(Math.abs(a.opacity - b.opacity) < .005, 'shell opacity')
    assert.equal(a.tint, b.tint, 'material tint')
    if (touch) {
      assert(Math.abs(a.ink - b.ink) < .01, 'ink opacity')
      assert(Math.abs(a.source - b.source) < .01, 'trigger opacity')
    } else assert.equal(a.sampler, b.sampler, 'backdrop sampler')
  }
  if (!touch) {
    assert(new Set(frames.map(f => f.rim)).size > 14, 'stationary menu edge')
    assert(new Set(frames.map(f => f.size)).size > 14, 'stationary menu projection')
  }
}

export async function check(page) {
  await page.setViewportSize({ width: 1360, height: 880 })
  if (!await page.evaluate(() => matchMedia('(pointer:fine)').matches && !!HTMLElement.prototype.showPopover)) return
  await selectTier(page, 'L2', 'menu material continuity')
  inspect(await page.evaluate(menuFrames, { touch:false }))
}
