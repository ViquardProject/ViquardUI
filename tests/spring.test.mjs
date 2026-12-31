import test from 'node:test'
import assert from 'node:assert/strict'
import { dropMode, spring, springChannel, switchMotion } from '../dist/packages/core/adjust-motion.js'
import { motion } from '../dist/packages/tokens/index.js'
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

test('C03 a tap spanning a slow frame shows the missed lift once without delaying travel or tint', () => {
  for (const checked of [true, false]) {
    const tap = () => {
      const knob = switchMotion()
      knob.update('sync', +checked, checked, 0)
      knob.update('press', +checked, checked, 100)
      knob.sample(100)
      knob.update('tap', +!checked, !checked, 128)
      knob.sample(128)
      return knob
    }
    const regular = tap(), sparse = tap()
    for (let now = 144; now < 290; now += 16) regular.sample(now)
    const raised = regular.sample(290)
    const expected = regular.sample(410)
    const first = sparse.sample(410)
    assert(first.h >= .95 && first.focus === 1)
    assert(Math.abs(first.h - raised.h) < 1e-10)
    assert(Math.abs(first.x - expected.x) < 1e-10)
    assert(Math.abs(first.fill - expected.fill) < 1e-10)
    const next = sparse.sample(426)
    assert(Math.abs(next.h - regular.sample(426).h) < 1e-10)
    assert(next.focus < 1)
    assert.equal(sparse.sample(1500).busy, false)
    assert.equal(tap().sample(1500).h, 0)
    assert.equal(tap().sample(410, true).h, 0)
    const cancelled = tap()
    cancelled.update('cancel', +checked, checked, 146)
    assert(cancelled.sample(410).h < .1)
  }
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

test('C03/C04 a sparse lift submits one physical crest and still runs on the input clock', () => {
  for (const [token, before, late, bounce] of [
    ['lift', 83, 184, 1], ['switchLiftOn', 114, 235, 2], ['switchLift', 92, 210, 2],
    ['lift', 89, 280, 1], ['lift', 46, 362, 1], ['switchLiftOn', 90, 359, 2],
  ]) {
    const { omega, damping } = motion[token]
    const expected = ms => spring(0, 0, 1, ms, omega, damping)
    const at = Math.PI * 1000 / (omega * Math.sqrt(1 - damping * damping))
    const lift = springChannel()
    lift.set(1, token, 1000)
    assert.equal(lift.tick(1000 + before), expected(before).x)
    const height = lift.tick(1000 + late)
    assert.equal(lift.tick(1000 + late), height)
    assert(Math.abs(height - expected(at).x) < 1e-10)
    assert(36 * (1 + .59 * height) > 57.24 + bounce)
    assert(Math.abs(lift.speed() - expected(late).v) < 1e-10)
    assert(Math.abs(lift.tick(1000 + late + 16) - expected(late + 16).x) < 1e-10)
    assert.equal(lift.tick(1600), 1)
    assert.equal(lift.busy(), false)
    // After the next crest there is no first-cycle feedback left to show.
    const paused = springChannel()
    paused.set(1, token, 0)
    paused.tick(before)
    const resumed = 3 * at + 1
    assert(Math.abs(paused.tick(resumed) - expected(resumed).x) < 1e-10)
  }
})

test('C04 regular refresh, release, interruption and long background stalls never replay an old crest', () => {
  const { omega, damping } = motion.lift
  const expected = ms => spring(0, 0, 1, ms, omega, damping)
  for (const hz of [30, 60, 120]) {
    const lift = springChannel()
    lift.set(1, 'lift', 0)
    for (let ms = 10; ms < 320; ms += 1000 / hz) {
      assert(Math.abs(lift.tick(ms) - expected(ms).x) < 1e-10)
    }
  }
  const lift = springChannel()
  lift.set(1, 'lift', 0)
  lift.tick(83)
  lift.set(0, 'sliderLower', 184)
  assert(Math.abs(lift.tick(184) - expected(184).x) < 1e-10)
  assert(Math.abs(lift.speed() - expected(184).v) < 1e-10)
  lift.tick(184, true)
  lift.set(1, 'lift', 200)
  assert.equal(lift.tick(384, true), 1)
  lift.set(0, 'direct', 400)
  lift.set(1, 'lift', 420)
  assert.equal(lift.tick(1420), 1)
  assert.equal(lift.busy(), false)
})

test('liquid pressure stores momentum, compresses on braking and rebounds at 30–144 Hz', () => {
  for (const hz of [30, 60, 120, 144]) {
    const dt = 1000 / hz
    function sweep(speed, reverse = false) {
      const drop = dropMode()
      const approach = Array.from({length: hz/2}, () => drop.tick(speed, dt))
      assert.equal(drop.tick(-speed, 0), approach.at(-1), 'input cannot advance the display clock')
      const brake = Array.from({length: Math.round(hz/10)}, () => drop.tick(reverse ? -speed : 0, dt))
      const rebound = Array.from({length: Math.round(hz/5)}, () => drop.tick(0, dt))
      for (let i=0; i<hz/3; i++) drop.tick(0, dt)
      assert(!drop.busy())
      assert.equal(drop.tick(0, dt), 0)
      return [Math.max(...approach), Math.min(...brake), Math.max(...rebound), brake[0]]
    }
    const [peak, trough, rebound, first] = sweep(1)
    assert(peak > .54 && peak < .58)
    assert(trough < -.22 && trough > -.26)
    assert(rebound > .06 && rebound < .1)
    assert(sweep(1, true)[3] < first - .06, 'reversing has a stronger initial impulse than stopping')
    assert.deepEqual(sweep(-1), [peak, trough, rebound, first])
    assert(sweep(.2)[0] < peak / 8, 'fine adjustments must not wobble like flicks')
  }
})

test('rapid reversals, suspended frames and motion cancellation leave finite, bounded drop strain', () => {
  for (const toggle of [false, true]) {
    const drop = dropMode(toggle)
    for (let i=0; i<150; i++) assert(Math.abs(drop.tick(i%2 ? 100 : -100, 4)) <= 1)
    assert(drop.busy())
    assert.equal(drop.tick(1, 500), 0)
    assert(!drop.busy())
    assert(drop.tick(.8, 32) > 0)
    assert.equal(drop.reset(), 0)
    assert(!drop.busy())
    assert.equal(drop.tick(NaN, 16), 0)
    assert.equal(drop.tick(1, Infinity), 0)
  }
})
