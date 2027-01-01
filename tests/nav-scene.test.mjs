import assert from 'node:assert/strict'
import test from 'node:test'
import { traceLens } from '../dist/packages/components/nav/nav-scene.js'
import { labelProjection } from '../dist/packages/components/nav/nav-dock.js'
import { registerScene } from '../dist/packages/components/shared/scene.js'

// A lifted segmented control at 2×. Keep the fixed rail's own highlight
// out of the optical path unless the test calls for a second light source.
const w = 116, h = 44, cx = 160, cy = 80
const bitmap = (width,height) => ({width,height,data:new Uint8ClampedArray(width*height*4)})
const grey = () => 64
function render(shade, {fine=true, dark=false, offset=0, redAt=Infinity, railHeight=100} = {}) {
  const source = bitmap(320,160), out = bitmap(2*w,2*h)
  for (let y=0,i=0;y<source.height;y++) for (let x=0;x<source.width;x++,i+=4) {
    const value = shade(x,y)
    source.data[i] = x >= redAt ? 255 : value
    source.data[i+1] = source.data[i+2] = value
    source.data[i+3] = 255
  }
  const plane = {source,sx:1,sy:1,cx,cy,railWidth:300,railHeight,cap:15,fine,dark}
  const frame = {lift:1,stretch:0,offset:offset/100,gleam:0}
  // Simulate a reused buffer. Pixels skipped by the new shape must clear.
  out.data.fill(255)
  traceLens(out,plane,w,h,offset,h/30,frame)
  return out.data
}

function assertNeutral(data) {
  for (let i=0;i<data.length;i+=4) {
    if (!data[i+3]) continue
    assert.equal(data[i],data[i+1])
    assert.equal(data[i+1],data[i+2])
  }
}

test('the travelling lens leaves the centre clear and uniform grey stays neutral', () => {
  for (const dark of [false,true]) for (const fine of [false,true]) {
    const pixels = render(grey,{dark,fine})
    assertNeutral(pixels)
    assert(pixels[4*w+3] > 128, 'missing top shoulder')
    for (let y=h-16;y<h+16;y++) for (let x=w-64;x<w+64;x++) {
      assert.equal(pixels[(y*2*w+x)*4+3],0)
    }
  }
})

test('straight shoulders retain the stronger upper light, the shadow and the unlit band', () => {
  for (const dark of [false,true]) {
    const pixels = render(grey,{dark})
    // Samples at 0.75, 2.25 and 4.25 CSS px in from each edge on a 2× grid.
    const at = row => pixels[(row*2*w+w)*4]
    assert.deepEqual([1,4,8,79,83,86].map(at),dark ? [93,57,64,64,57,85] : [120,57,64,64,57,105])
  }
})

test('each point on the straight shoulder follows its own backdrop in both directions', () => {
  const bars = x => (x*29)%256
  const home = render(bars)
  const row = (data,x) => data[(2*w+x)*4+1]
  assert.notEqual(row(home,w),row(home,w+12))
  // Exclude the 22 px curved ends plus the 6 px travel on each side.
  for (const offset of [-6,6]) {
    const moved = render(bars,{offset})
    for (let x=56;x<2*w-56;x++) assert.equal(row(moved,x),row(home,x+2*offset))
  }
})

test('reversing monochrome bars reverses visible red/blue fringes on both axes', () => {
  for (const axis of [(x,y)=>x, (x,y)=>y]) {
    const bars = (x,y) => (Math.floor(axis(x,y)/4)%2)*255
    const a = render(bars), b = render((x,y)=>255-bars(x,y))
    const coarse = render(bars,{fine:false})
    assertNeutral(coarse)
    let red = 0, blue = 0
    for (let i=0;i<a.length;i+=4) {
      if (a[i+3] < 128) continue
      assert.equal(a[i+1],coarse[i+1], 'the central wavelength must not move')
      const first = a[i]-a[i+2], reversed = b[i]-b[i+2]
      // Count resolved differences, ignoring sub-byte quantisation noise.
      if (Math.min(Math.abs(first),Math.abs(reversed)) < 4) continue
      assert(first*reversed < 0)
      if (first>0) red++
      else blue++
    }
    assert(red > 50 && blue > 50, 'both edge polarities should split')
  }
})

test('the fixed rail supplies a refracting contrast edge even over a flat background', () => {
  const fine = render(grey,{railHeight:30})
  const coarse = render(grey,{railHeight:30,fine:false})
  assertNeutral(coarse)
  let resolved = 0
  for (let i=0;i<fine.length;i+=4) {
    if (fine[i+3] >= 128 && Math.abs(fine[i]-fine[i+2]) > 4) resolved++
  }
  assert(resolved > 50)
})

test('an exterior red patch reaches only the near rim as the lens approaches', () => {
  const offset = 34, redAt = cx+offset+w/2+8
  for (const fine of [false,true]) {
    assert.deepEqual(render(grey,{fine,redAt}),render(grey,{fine}))
    const base = render(grey,{fine,offset}), near = render(grey,{fine,offset,redAt})
    let hits = 0
    for (let i=0;i<near.length;i+=4) {
      assert.equal(near[i+1],base[i+1])
      assert.equal(near[i+2],base[i+2])
      assert.equal(near[i+3],base[i+3])
      if (near[i]===base[i]) continue
      assert(i/4%(2*w) > 1.6*w, 'reflection escaped the right cap')
      if (near[i+3]>=128 && near[i]-base[i]>8) hits++
    }
    assert(hits>20, 'no response to exterior light')
  }
})

// A minimal dock without SVG displacement or a roundRect ornament. Delay
// registration until the lens is held and no animation frames are pending.
function fixture(t, hosted=true) {
  const host={}, dataset={tier:'L2'}, controller=new AbortController()
  let resize, ready, canvas, pixels, reads=0, drawn=0
  const context={
    createImageData:bitmap,
    putImageData(image) { pixels=image;drawn++ }
  }
  const doc={documentElement:{dataset},createElement:()=>({style:{},getContext:()=>context,remove(){}})}
  const mock={
    document:doc,devicePixelRatio:3,window:{devicePixelRatio:3},matchMedia:()=>({matches:false}),
    DOMRect:class {},
    ResizeObserver:class {
      constructor(cb){ resize=(width,height)=>cb([{contentRect:{width,height}}]) }
      observe() {}
      disconnect(){ resize=undefined }
    },
    MutationObserver:class {
      constructor(cb){ ready=cb }
      observe() {}
      disconnect(){ ready=undefined }
    }
  }
  for(const [key,value] of Object.entries(mock)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>previous ? Object.defineProperty(globalThis,key,previous) : delete globalThis[key])
  }
  const face={style:{removeProperty(){}}}, shell={
    dataset:{}, querySelector:()=>face, prepend(node){ canvas=node },
    removeAttribute(){ delete this.dataset.prism },hasAttribute(){ return 'prism' in this.dataset }
  }
  const bar={
    querySelector:()=>shell,matches:()=>true,getAttribute:()=>null,hasAttribute:()=>true,
    closest:selector=>hosted && selector==='.vq-glass-host' ? host : null,
    getBoundingClientRect:()=>({left:0,top:50,width:320,height:60})
  }
  const project=labelProjection(bar,controller.signal)
  const register=()=>registerScene(host,()=>{
    reads++
    const source=bitmap(320,160)
    source.data.fill(80)
    return {source,card:{left:0,top:0,width:320,height:160},crop:0,zoom:1}
  })
  return {resize,register,dataset,controller,project,inspect:()=>({pixels,reads,drawn,canvas,ready,resize})}
}

test('a late backdrop paints a stationary held lens once and follows subsequent movement', t=>{
  const {resize,register,controller,project,inspect}=fixture(t)
  resize(80,54)
  const frame={lift:1,offset:0,stretch:0,gleam:0}
  project(frame)
  assert.equal(inspect().drawn,0)
  register()
  inspect().ready()
  const {pixels,canvas}=inspect()
  assert.equal(inspect().ready,undefined)
  assert.equal(inspect().drawn,1)
  assert(pixels.data[Math.floor(pixels.width/2)*4+3]>128)
  assert.equal(pixels.data[4*(Math.floor(pixels.height/2)*pixels.width+Math.floor(pixels.width/2))+3],0)
  project({...frame,offset:.5})
  assert.equal(inspect().reads,1)
  assert.equal(inspect().drawn,2)
  project({...frame,lift:0})
  assert.equal(canvas.width*canvas.height,0)
  controller.abort()
  assert.equal(inspect().resize,undefined)
})

test('a wide standalone rail with no field or registered backdrop skips the scene canvas', t=>{
  const {resize,controller,project,inspect}=fixture(t,false)
  resize(230,44)
  project({lift:1,offset:0,stretch:0,gleam:0})
  assert.equal(inspect().canvas,undefined)
  assert.equal(inspect().ready,undefined)
  controller.abort()
})

test('large text retains a bounded scene and reduced motion prevents a new projection', t=>{
  const {resize,register,controller,dataset,project,inspect}=fixture(t)
  resize(170,88)
  register()
  const frame={lift:1,offset:0,stretch:0,gleam:0}
  project(frame)
  const {pixels}=inspect()
  assert(pixels.width*pixels.height<=32000)
  project({...frame,lift:0})
  dataset.motion='reduce'
  project(frame)
  assert.equal(inspect().drawn,1)
  controller.abort()
})

test('a held projection survives a zero-width reflow without repainting duplicate samples', t => {
  const { resize, register, controller, project, inspect } = fixture(t)
  const pose = { lift:1, offset:.5, stretch:0, gleam:0 }
  register()
  resize(80,54)
  project(pose)
  const first = inspect().canvas
  project({...pose})
  assert.equal(inspect().drawn,1)
  resize(0,54)
  assert.equal(first.width*first.height,0)
  resize(64,54)
  assert.equal(inspect().drawn,2)
  assert.notEqual(inspect().canvas,first)
  project({...pose,gleam:.02})
  assert.equal(inspect().drawn,3)
  resize(0,0)
  project({...pose,lift:0})
  resize(64,54)
  assert.equal(inspect().drawn,3,'a cancelled pose reappeared')
  controller.abort()
})
