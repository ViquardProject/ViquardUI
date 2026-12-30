import assert from 'node:assert/strict'
import { test } from 'node:test'
import { swipeShape } from '../dist/packages/components/shared/swipe.js'

function stroke() {
  const drop = swipeShape()
  drop.sample({ type: 'pointerdown', clientX: 100 })
  drop.tick(100)
  return drop
}

test('C04/C08/C09/C10 accumulate a round trip even when the last coordinate is unchanged', () => {
  const separate = stroke(), grouped = stroke()
  for (const x of [132,100]) separate.sample({clientX:x})
  grouped.sample({clientX:100, getCoalescedEvents:()=>[{clientX:132},{clientX:100}]})
  // Repeated requests in the same frame must neither spend nor replay the path.
  assert.equal(separate.tick(100),0)
  const first = separate.tick(116)
  assert(first>.3 && separate.speed()<0)
  assert.equal(first,grouped.tick(116))
  assert.equal(first,separate.tick(116))
  for (let now=132;now<=820;now+=16) assert.equal(separate.tick(now),grouped.tick(now))
  assert(!separate.busy())
  assert.equal(separate.tick(900),0)
  separate.sample({clientX:120})
  assert(separate.tick(2250)>.2, 'first move after an idle hold')
  separate.reset()
  assert.equal(separate.speed(),0)
  assert(!separate.busy())
})

test('fast strokes retain a response on every reversal at 30–144 Hz, fine movement stays quiet', () => {
  for (const hz of [30,60,90,120,144]) {
    const dt = 1000/hz
    function peaks(speed) {
      const drop = stroke()
      let x = 100, t = 100
      return [1,-1,1,-1].map(dir=>{
        const widths = []
        for (let i=0;i<Math.round(96/dt/Math.max(1,speed));i++) {
          x += dir*speed*dt
          drop.sample({clientX:x})
          widths.push(drop.tick(t+=dt))
        }
        assert(widths.every(w=>Math.abs(w)<1.2))
        return Math.max(...widths)
      })
    }
    assert(peaks(.2).every(w=>w<.02))
    assert(peaks(1).every(w=>w>.45))
    assert(peaks(2).every(w=>w>.28))
  }
})
