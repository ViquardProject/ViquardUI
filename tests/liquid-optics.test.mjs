import test from 'node:test'
import assert from 'node:assert/strict'
import { capRay } from '../dist/packages/core/optics.js'
import { wallRay } from '../dist/apps/lab/photo-rays.js'

test('the cap has one continuous return at every lift, including the optical axis', () => {
  for (const lift of [0,.25,.5,.75,1]) {
    let folds = 0, previous = 0, falling = false
    for (let i=0;i<=10000;i++) {
      const r = i/10000
      const ray = capRay(r,lift)
      const sample = r-ray.bend
      assert(sample >= 0 && sample <= r)
      assert.equal(ray.outside > 0,ray.reflectZ < 0)
      assert(Number.isFinite(ray.outside))
      if ((sample < previous) !== falling) {
        falling = !falling
        folds++
        assert(r > .80 && r < .83)
      }
      assert(Math.abs(sample-previous)<.0005)
      previous = sample
    }
    assert.equal(folds,1)
  }
})

test('normal dispersion bends blue more and the outer field sees outside the silhouette', () => {
  assert.equal(capRay(0,1).bend,0)
  assert.equal(capRay(.8,1).outside,0)
  assert(capRay(.98,1).outside > .4 && capRay(.98,1).outside < .6)
  for (const r of [.2,.5,.8,.85,.93,.995]) {
    const red = capRay(r,1,1.479)
    const green = capRay(r,1)
    const blue = capRay(r,1,1.501)
    assert(red.bend < green.bend && green.bend < blue.bend)
    assert.equal(red.outside,blue.outside)
  }
})

// Independent published 300×64 pt ramp bins. This validates the fit to
// those samples only, not the appearance of a phone or a different shape.
test('clear media toolbar bends straight walls and ends separately', () => {
  const x = [1.5,2.5,3.5,5,7,9,11.5,14.5,18]
  const expected = [[35.5,27.1,21.7,15.8,10.3,6.8,4,1.8,.1],[25.5,21.2,17.7,13.9,10,6.7,3.8,1.6,.3]]
  expected.forEach((bins,side) => {
    const error = bins.reduce((sum,target,i) => sum+(wallRay(x[i],20,side).bend-target)**2,0)
    assert(Math.sqrt(error/bins.length)<.18)
    assert.equal(wallRay(20,20,side).bend,0)
    assert.equal(wallRay(32,20,side).bounce,0)
  })
})
