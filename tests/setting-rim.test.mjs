import { test } from 'node:test'
import assert from 'node:assert/strict'
import { projection } from '../dist/apps/lab/setting-rim.js'

// Isolate transmission, the exterior reflection and tangential alignment in
// the red, green and blue channels, without browser colour management.
function fixture() {
  const box = { x:0, y:0, w:140, h:56, radius:16 }
  const width = box.w+32, height = box.h+32
  const data = new Uint8ClampedArray(width*height*4)
  let pixels, allocations = 0, composites = 0
  const dst = {
    canvas:{width:box.w,height:box.h},
    createImageData(w,h) {
      allocations++
      return {data:new Uint8ClampedArray(w*h*4)}
    },
    drawImage() { composites++ }
  }
  const source = {
    canvas:{width,height},
    getImageData:() => ({width,height,data}),
    putImageData(image) { pixels = image.data }
  }
  const render = projection(dst,source)
  function draw(exterior, fine = true, shape = box, dark = false) {
    for (let y=0; y<height; y++) for (let x=0; x<width; x++) {
      const index = (y*width+x)*4
      data[index] = 18*(y-16)
      data[index+1] = y<16 ? exterior : 0
      data[index+2] = x===50 ? 255 : 0
      data[index+3] = 255
    }
    render(box,[shape],1,0,fine,dark)
  }
  function read(x,y) {
    const i = (y*box.w+x)*4
    return Array.from(pixels.slice(i,i+4))
  }
  return { draw,read,source,counts:() => [allocations,composites] }
}

test('both quality levels fold the ramp along the normal and preserve straight-wall tangents', () => {
  const {draw,read} = fixture()
  for (const fine of [false,true]) {
    draw(0,fine)
    assert(read(34,0)[0] > read(34,3)[0]+40)
    assert(read(34,6)[0] > read(34,3)[0])
    for (let row=0; row<6; row++) {
      assert(read(34,row)[2] > 210)
      assert(read(33,row)[2] < 25 && read(35,row)[2] < 25)
    }
    assert.equal(read(70,28)[3],0)
    assert.equal(read(0,0)[3],0)
  }
})

test('a change outside the glass reaches its near rim without leaking into the reading area', () => {
  const {draw,read,counts} = fixture()
  draw(0)
  const base = read(70,0)
  draw(255)
  assert(read(70,0)[1] >= base[1]+10)
  assert.equal(read(70,0)[0],base[0])
  assert.equal(read(70,28)[3],0)
  draw(0)
  assert.deepEqual(read(70,0),base)
  assert.deepEqual(counts(),[1,3])
  draw(255,true,{x:20,y:12,w:100,h:32,radius:16})
  assert.equal(read(70,0)[3],0)
  assert(read(70,12)[3]>200)
  assert.deepEqual(counts(),[2,4])
})

test('a refused read never paints the previous projection', () => {
  const {draw,source,counts} = fixture()
  draw(255)
  source.getImageData = () => { throw new Error('local read unavailable') }
  draw(0)
  assert.deepEqual(counts(),[1,1])
})

test('dark glass adds no lamp to black channels and still reflects exterior light at both tiers', () => {
  const {draw,read} = fixture()
  for (const fine of [false,true]) {
    draw(0,fine,undefined,true)
    // The green channel is entirely black. Even the curved corners must
    // remain black, while the red ramp still bends towards the near edge.
    for (let y=0;y<56;y++) for (let x=0;x<140;x++) assert.equal(read(x,y)[1],0)
    assert(read(34,0)[0]>read(34,3)[0]+40)
    draw(255,fine,undefined,true)
    assert(read(70,0)[1]>=10)
    assert.equal(read(70,28)[3],0)
    draw(0,fine)
    assert(Array.from({length:9},(_,row)=>read(70,row)[1]).some(g=>g>0))
  }
})
