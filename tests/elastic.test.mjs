import assert from 'node:assert/strict'
import test from 'node:test'
import { edgePull, grip, momentum, recoil, recoilMs, releaseSkin, rubber } from '../dist/packages/core/elastic.js'

test('pull gain falls continuously and diagonal travel stays inside a single ellipse', () => {
  let last = 0, gain = 1
  for (let i=1;i<=400;i++) {
    const x = rubber(i,15,.55)
    assert(x>last && x<15 && x-last<gain)
    assert.equal(rubber(-i,15,.55),-x)
    gain = x-last
    last = x
  }
  assert.equal(rubber(5,0),0)
  const button = grip(42,42,false)
  for (const [x,y] of [[0,0],[18,-18],[100,30],[-34,-79],[0,700]]) {
    const pose = button(x,y,1)
    assert(Math.hypot(pose.x/(.34*42),pose.y/(.35*42))<1)
    assert(Math.abs(pose.xx*pose.yy-pose.xy**2 - 1.182**2)<1e-6)
  }
  assert(button(64,0,1).xx > grip(225,36,false)(64,0,1).xx)
})

test('release continues visible momentum, ignores old flicks and crosses home before settling', () => {
  const contact = grip(44,44,false)
  const held = contact(65,8,1)
  const velocity = momentum(0)
  velocity.track(held,25)
  const launch = velocity.lift(25)
  velocity.track(held,300)
  assert(launch.vx > 40 && launch.vy>0 && velocity.lift(300).vx<.25)
  assert(releaseSkin(held,launch.vx,launch.vy,30).x>releaseSkin(held,0,0,30).x)
  const peak = releaseSkin(held,0,0,204)
  assert(peak.x < -.12*held.x && peak.x > -.18*held.x && peak.xx < 1)
  const caught = grip(44,44,false,peak)(0,0,1)
  for (const key in peak) assert(Math.abs(peak[key]-caught[key])<1e-9)
  assert(Math.abs(releaseSkin(held,0,0,recoilMs).x)<.06)
})

test('regrabbing follows the visible pose and reverses even on the first release frame', () => {
  for (const dir of [-1,1]) for (const dx of [90,1400]) {
    const held = grip(160,58,false)(dir*dx,0,0)
    for (const ms of [0,8,16,32,64]) {
      const visible = releaseSkin(held,dir*100,0,ms)
      const grab = grip(160,58,false,visible)
      assert.deepEqual(grab(0,0,0),visible)
      assert(Math.abs(grab(-dir*5,0,0).x-visible.x+dir*2.8) < 1e-8)
      assert(grab(-dir*90,0,0).x*dir < 0,'reverse at '+ms+' ms')
    }
  }
  const edge = grip(160,58,false)(1400,300,0)
  const pull = grip(160,58,false,edge)
  assert.deepEqual(pull(0,0,0),edge)
  for (const [dx,dy] of [[100,0],[0,-150],[-200,140],[900,700]]) {
    const next = pull(dx,dy,0)
    assert(Math.hypot(next.x/32,next.y/18) < 1)
    assert(Math.abs((next.x-edge.x)*dy - (next.y-edge.y)*dx) < 1e-8)
  }
})

test('recoil timing is independent of refresh rate', () => {
  const at = recoil(18,-80,0,300)
  for (const hz of [60,90,120]) {
    let state = {x:18,v:-80}
    for(let n=0;n<.3*hz;n++) state = recoil(state.x,state.v,0,1000/hz)
    assert(Math.abs(state.x-at.x)<1e-8 && Math.abs(state.v-at.v)<1e-7)
  }
})

test('catching an edge holds the visible offset and resists only the remaining travel', () => {
  for (const dir of [-1, 1]) {
    const edge = edgePull()
    edge.set(dir * 90, 16, 0)
    edge.tick(600)
    edge.set(undefined, 16, 600)
    const visible = edge.tick(650)
    edge.tick(658)
    edge.hold(visible, 16)
    assert.equal(edge.tick(700), visible)
    assert.equal(edge.busy(), false)
    edge.set(visible + dir * 4, 16, 700)
    const extended = edge.tick(1300) * dir
    assert(extended > Math.abs(visible) && extended < Math.min(16, Math.abs(visible) + 4))
    edge.set(visible / 2, 16, 1300)
    assert.equal(edge.tick(1900), visible / 2)
    edge.set(0, 16, 1900)
    edge.tick(2500)
    edge.set(dir * 8, 16, 2500)
    assert.equal(edge.tick(3100), rubber(dir * 8, 16, .55))
  }
})

test('an interrupted end stop holds its painted centre until the contact moves', () => {
  for (const sign of [-1,1]) for(const hz of [60,90,120]) {
    const edge=edgePull()
    edge.set(sign*145,13,1)
    edge.tick(133)
    edge.set(undefined,13,133)
    const seen=edge.tick(133+2000/hz)
    edge.hold(seen,13)
    const first=200
    for(let n=0;n<12;n++) {
      assert.equal(edge.tick(first+1000*n/hz),seen)
      assert.equal(edge.busy(),false)
    }
    edge.set(seen*.6,13,450)
    assert.equal(edge.tick(450),seen*.6)
    edge.set(0,13,470)
    assert.equal(edge.tick(471),0)
    edge.set(-sign*47,13,500)
    const next=edge.tick(570)*sign
    assert(next<0 && next>-13)
    edge.set(undefined,13,600)
    assert.equal(edge.tick(600+recoilMs),0)
  }
})
