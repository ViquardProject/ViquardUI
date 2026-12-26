import test from 'node:test'
import assert from 'node:assert/strict'
import { fusionField, fusionPath, pinch, column, stretchMatrix } from '../dist/packages/core/fusion.js'
import { inspectSource } from '../tools/boundaries.mjs'
import { readFileSync } from 'node:fs'

test('a single capsule narrows to a point, then two circular caps recover without a step', () => {
  for (const [r,closed,open] of [[18,37,44],[20,51,56],[23,46,75],[14,28,32]]) {
    let before = Infinity
    for (let i=0;i<=500;i++) {
      const p = i/500, distance = closed + p*(open-closed)
      const f = fusionField(r,distance,p)
      const center = column(f,0)
      assert(f.throat <= before + .0001)
      before = f.throat
      if (Math.abs(p-pinch) < 1e-6) assert(Math.abs(center.value) < 1e-5)
      else assert.equal(center.value < 0,p < pinch)
      const shape = fusionPath(f,open+2*r)
      assert(!/NaN|Infinity/.test(shape + fusionPath(f,open+2*r,.85)))
      if (Math.abs(p-pinch) > .0001) assert.equal(shape.match(/M/g).length,p<pinch ? 1 : 2)
      for (const sign of [-1,1]) {
        const outer = column(f,sign*(f.a+r))
        assert(Math.abs(outer.value)<1e-6)
        if (f.k <= .001) continue
        const left = column(f,sign*(f.k-1e-8)), right = column(f,sign*f.k)
        assert(Math.abs(left.value-right.value)<1e-5 && Math.abs(left.normal-right.normal)<.001)
      }
    }
  }
})

test('a free disc has a neutral centre and directional stretch preserves area', () => {
  const field = fusionField(20,0,1)
  assert.equal(column(field,0).value,-400)
  for (const [x,y] of [[0,0],[60,950],[-80,-43],[-790,414],[1,1]]) {
    const {xx,xy,yy} = stretchMatrix(x,y,475,.15)
    assert(Math.abs(xx*yy-xy*xy-1)<1e-8)
    assert(xx<=1.15 && yy<=1.15)
    assert.deepEqual(stretchMatrix(-x,-y,475,.15),{xx,xy,yy})
  }
})

test('the field stays independent of browser and DOM APIs', () => {
  inspectSource('core/fusion.ts',readFileSync('packages/core/fusion.ts','utf8'))
})

test('a cover can only publish after its own decode while the projection is still live', async t => {
  const { unionGlass } = await import('../dist/packages/components/nav/nav-union-glass.js')
  const controller = new AbortController()
  const dataset = { tier: 'L1' }
  const decodes = []
  let scheduled = 0, cancelled = 0
  const image = Object.assign(new EventTarget(), {
    complete:true, naturalWidth:600,
    decode:() => new Promise((resolve,reject) => decodes.push({resolve,reject}))
  })
  const replacements = {
    document:Object.assign(new EventTarget(),{ documentElement:{dataset} }),
    window:new EventTarget(),
    matchMedia:() => Object.assign(new EventTarget(),{matches:false}),
    MutationObserver:class { observe() {} disconnect() {} },
    requestAnimationFrame:() => ++scheduled,
    cancelAnimationFrame:() => cancelled++
  }
  for (const [key,value] of Object.entries(replacements)) {
    const original = globalThis[key]
    globalThis[key] = value
    t.after(() => {
      if (original === undefined) delete globalThis[key]
      else globalThis[key] = original
    })
  }
  t.after(() => controller.abort())
  const texture = unionGlass({}, {}, {}, image, controller.signal)
  image.dispatchEvent(new Event('load'))
  assert.equal(scheduled,0, 'Load does not guarantee readable pixels')
  decodes[0].resolve()
  await Promise.resolve()
  assert.equal(scheduled,0, 'A replaced cover must not schedule a draw')
  decodes[1].resolve()
  await Promise.resolve()
  assert.equal(scheduled,1)
  const broken = texture.invalidate()
  assert.equal(cancelled,1)
  decodes[2].reject(new Error('Bad image'))
  await broken
  const pending = texture.invalidate()
  dataset.tier = 'L0'
  await texture.invalidate()
  decodes[3].resolve()
  await pending
  dataset.tier = 'L1'
  const last = texture.invalidate()
  controller.abort()
  decodes[4].resolve()
  await last
  assert.equal(scheduled,1, 'A failed, downgraded or disposed surface must not resume')
})
