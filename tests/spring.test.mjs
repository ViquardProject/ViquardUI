import test from 'node:test'
import assert from 'node:assert/strict'
import { springChannel, switchMotion } from '../dist/packages/core/adjust-motion.js'
import data from './fixtures/switch-motion.json' with { type: 'json' }

function compare(measured, predicted, limit) {
  assert.equal(predicted.length, measured.length)
  const errors = measured.map((value, i) => Math.abs(value - predicted[i]))
  assert(Math.max(...errors) < limit, JSON.stringify(errors))
  const rms = Math.sqrt(errors.reduce((sum, e) => sum + e * e, 0) / errors.length)
  assert(rms < limit / 2)
}

test('C03 native press peak, stable hold, release tint and rest', () => {
  const { pressOff, releaseOffToOn } = data
  const knob = switchMotion()
  knob.update('sync', 0, false, 0)
  knob.update('press', 0, false, 0)
  const width = pressOff.ms.map(t => 36 * (1 + .59 * knob.sample(t).h))
  compare(pressOff.outerWidthPt, width, 2)
  const hold = knob.sample(1250)
  assert.equal(hold.h, 1)
  assert.equal(hold.busy, false)
  knob.update('drag', 1.05, false, 1250)
  assert.equal(knob.sample(1250).x, 0)
  const moving = knob.sample(1325)
  assert(moving.x > .25 && moving.x < .8 && moving.speed > 0)
  assert.equal(moving.fill, 0)
  assert.equal(knob.sample(2500).x, 1.05)
  knob.update('release', 1, true, 2500)
  const tint = releaseOffToOn.ms.map(t => knob.sample(2500 + t).fill)
  compare(releaseOffToOn.greenFraction, tint, .03)
  const rest = knob.sample(3150)
  assert.deepEqual([rest.x, rest.fill, rest.h, rest.busy], [1, 1, 0, false])
})

test('C03 short tap stays transparent in flight, with no large positional bounce', () => {
  const { ms, centerPt, releaseMarkerMs } = data.tapOnToOff
  const knob = switchMotion()
  knob.update('sync', 1, true, 0)
  knob.update('press', 1, true, 0)
  const phases = ms.map(t => {
    if (t === releaseMarkerMs) knob.update('tap', 0, false, t)
    return knob.sample(t)
  })
  compare(centerPt, phases.map(p => 23 * (p.x - .5)), 1.6)
  assert(phases.some(p => p.x > .35 && p.x < .65 && p.h > 1))
  assert(phases.every(p => p.x >= -.01 && p.x <= 1))
  assert(phases.at(-1).h < .03)
})

test('C03 the shell continues to stretch after a drag, compresses once and defocuses before settling', () => {
  const path = data.dragOffToOn.dragDeltaPt
  for (const hz of [30, 60, 120]) {
    const knob = switchMotion()
    knob.update('sync', 0, false, 0)
    knob.update('press', 0, false, 1)
    let i = 0, peak = 0, trough = 0, peakAt = 0, troughAt = 0
    for (let t = 2; t < 2450; t += 1000 / hz) {
      while (i < path.length && 1267 + Math.round(i * 1000 / 60) <= t) {
        const at = 1267 + Math.round(i * 1000 / 60)
        knob.update('drag', Math.min(1.053, path[i++] / 23), false, at)
      }
      const { stretch } = knob.sample(t)
      if (stretch > peak) { peak = stretch; peakAt = t - 1267 }
      if (stretch < trough) { trough = stretch; troughAt = t - 1267 }
      if (t > 1950) assert(stretch < .001)
    }
    assert(peak > .018 && peak < .035 && peakAt > 235 && peakAt < 338)
    assert(trough < -.009 && trough > -.022 && troughAt > 480 && troughAt < 615)
    assert(!knob.sample(2799).busy)
    knob.update('release', 1, true, 2800)
    const landing = knob.sample(2870)
    assert(landing.focus < .5 && landing.h > .6)
    assert.equal(knob.sample(2930).focus, 0)
    const dip = knob.sample(3130)
    assert(dip.h < -.01 && dip.h > -.035)
    const settled = knob.sample(3460)
    assert.deepEqual([settled.h, settled.x, settled.stretch, settled.busy], [0, 1, 0, false])
  }
})

test('M03 continuous velocity on reversal and agreement at different refresh rates', () => {
  for (const hz of [30, 60, 120]) {
    const knob = switchMotion()
    knob.update('sync', 0, false, 0)
    knob.update('tap', 1, true, 0)
    for (let i = 1; 1000 * i / hz < 80; i++) knob.sample(1000 * i / hz)
    const before = knob.sample(80)
    knob.update('tap', 0, false, 80)
    const after = knob.sample(80)
    assert(before.speed > 0 && before.x > 0)
    assert.deepEqual(after, before)
    assert(knob.sample(90).x > after.x)
    assert(knob.sample(220).speed < 0)
    assert.equal(knob.sample(950).busy, false)
    knob.update('tap', 1, true, 960, true)
    const instant = knob.sample(960, true)
    assert.deepEqual([instant.h, instant.x, instant.fill, instant.busy], [0, 1, 1, false])
  }
})

test('M08 a moving selection carries its velocity into a soft landing', () => {
  const x = springChannel(50)
  x.set(50, 'direct', 0, 180)
  x.set(50, 'settle', 0)
  assert.equal(x.speed(), 180)
  assert(x.tick(30) > 51)
  assert.equal(x.tick(650), 50)
  assert.equal(x.busy(), false)
})
