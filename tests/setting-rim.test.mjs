import { test } from 'node:test'
import assert from 'node:assert/strict'
import { exposePaper, panelInk, projection } from '../dist/apps/lab/setting-rim.js'
import { lens } from '../dist/apps/lab/photo-rays.js'
import { paintScene } from '../dist/apps/lab/scenery.js'

// Isolate transmission, the exterior reflection and tangential alignment in
// the red, green and blue channels, without browser colour management.
function fixture(grey) {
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
      if (grey) data[index] = data[index+1] = data[index+2] = grey(x,y)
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

test('only a gradient across the edge splits RGB in L2, with opposite shifts at opposite edges', () => {
  // Two rising ramps steep enough to resolve a subpixel shift after 8-bit encoding.
  const ramp = fixture((x,y) => 16*(y<44 ? y-18 : y-54))
  const tangent = fixture(x => 2*x)
  const flat = fixture(() => 124)
  for (const fine of [false,true]) {
    for (const probe of [flat,tangent,ramp]) {
      probe.draw(0,fine,undefined,true)
      for (const y of [0,55]) {
        const [r,g,b] = probe.read(70,y)
        if (probe === ramp && fine) assert(y===0 ? r<b : r>b)
        else assert(r===g && g===b)
      }
    }
  }
})

test('an undersampled panel still sees a stripe beyond the edge without washing its centre', () => {
  const shape = {x:0,y:0,w:320,h:256,radius:32}
  // Four CSS pixels per texel, typical of a large sheet under L1.
  const width = 88, height = 72
  const data = new Uint8ClampedArray(width*height*4)
  let painted
  const render = projection({
    canvas:{width:80,height:64},
    drawImage() {},
    createImageData:(w,h)=>({data:new Uint8ClampedArray(w*h*4)})
  },{
    canvas:{width,height},
    getImageData:()=>({width,height,data}),
    putImageData:image=>{ painted=image.data }
  })
  for (let x=0;x<width;x++) for (let y=0;y<4;y++) data[(y*width+x)*4]=255
  render(shape,[shape],1,0,false,true)
  assert(painted[40*4] > 30)
  assert(painted[40*4+3] > 210)
  assert.equal(painted[(32*80+40)*4+3],0)
})

test('paper brightness changes the ink without changing the source or flickering near the threshold', () => {
  const sample = value => ({data:new Uint8ClampedArray(48*36*4).fill(value),width:48,height:36})
  const middle = sample(125)
  assert.equal(panelInk(sample(18),undefined),'white')
  assert.equal(panelInk(sample(202),undefined),'black')
  for (const ink of ['white','black']) assert.equal(panelInk(middle,ink),ink)
  const highlight=sample(202), shadow=sample(18)
  exposePaper(highlight,'white')
  exposePaper(shadow,'black')
  assert(highlight.data[0]<118 && shadow.data[0]>126)
  assert.equal(highlight.data[3],202)
  assert.equal(shadow.data[3],18)
  assert.deepEqual(middle,sample(125))
})

test('the exterior reflection margin cannot reverse a short menu’s foreground', () => {
  const area = {x:0,y:0,w:92,h:26}
  const width=area.w+32, height=area.h+32
  const data = new Uint8ClampedArray(width*height*4)
  for (const outside of [0,255]) {
    data.fill(outside)
    for (let y=16;y<height-16;y++) {
      data.fill(outside ? 84 : 171,(y*width+16)*4,(y*width+width-16)*4)
    }
    assert.equal(panelInk({data,width,height},undefined,area),outside ? 'white' : 'black')
  }
})

test('a registered image reaches the face before public lettering is added to the rim source', () => {
  const area = {x:70,y:20,w:100,h:60}
  const cover = {complete:true,naturalWidth:200,naturalHeight:100}
  const picture = {...area,x:50,w:150,h:75,radius:0,cover}
  const label = {...area,text:'Label',font:'14px sans-serif',ink:'red'}
  const events = []
  const brush = {
    fillRect(){}, save(){}, beginPath(){}, rect(){}, clip(){}, restore(){},
    drawImage(source,...crop) { assert.equal(source,cover); events.push(crop) },
    fillText(text) { events.push(text) }
  }
  const transmit = () => events.push('face')
  paintScene(brush,[label,picture],area,false,transmit)
  assert.deepEqual(events,[[-20,0,150,75],'face','Label'])
  events.length = 0
  // A picture just outside the panel still supplies reflected rays.
  paintScene(brush,[label,{...picture,x:174}],area,false,transmit)
  assert.deepEqual(events,[[104,0,150,75],'Label'])
  events.length = 0
  paintScene(brush,[label],area,false,transmit)
  assert.deepEqual(events,['Label'])
})

test('photo toolbar preserves the centre and only disperses gradients along the normal in L2', () => {
  const w=164,h=42
  for (const fine of [false,true]) {
    const {sw,sh,pad,project} = lens(w,h,fine)
    const crop = new Uint8ClampedArray(sw*sh*4)
    const output = new Uint8ClampedArray(w*h*4)
    const channel = (y,c)=>output[4*(w*y+w/2)+c]
    for (let y=0;y<sh;y++) for(let x=0;x<sw;x++) {
      const i=4*(sw*y+x)
      crop[i]=crop[i+1]=crop[i+2]=y*11%190+25
      crop[i+3]=255
    }
    project(crop,output)
    for (let y=16;y<26;y++) for(let c=0;c<3;c++) assert.equal(channel(y,c),crop[4*sw*(pad+y)])
    if (fine) {
      assert(channel(0,0)<channel(0,2))
      assert(channel(h-1,0)>channel(h-1,2))
    } else for (let y=0;y<h;y++) assert.equal(channel(y,0),channel(y,2))
    crop.fill(120)
    project(crop,output)
    for (let y=0;y<h;y++) assert.equal(channel(y,0),channel(y,2))
  }
})
