import test from 'node:test'
import assert from 'node:assert/strict'
import { capRay, sampleGlass, transferTables } from '../dist/packages/core/optics.js'
import { rimLight } from '../dist/packages/components/shared/bevel.js'
import { facet } from '../dist/packages/components/shared/facet.js'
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

test('interpolation and exterior reflection mix light, including on one-row images', () => {
  const scene = { width:2, height:1, data:new Uint8ClampedArray([255,0,0,255,0,0,255,255]) }
  const pixel = new Uint8ClampedArray(4)
  function sample(x,reflection) {
    sampleGlass(scene,transferTables(),pixel,0,x,0,0,0,1,0,reflection,0)
    return [...pixel]
  }
  assert.deepEqual(sample(.5,0),[188,0,188,0])
  assert.deepEqual(sample(0,.5),sample(.5,0))
  assert.deepEqual(sample(-1,0),[255,0,0,0])
  assert.deepEqual(sample(2,0),[0,0,255,0])
})

test('spectral separation follows the shoulder normal and vanishes on the flat face', () => {
  for (const h of [16,38,84]) {
    const ray = (x,y) => facet(160,h,h/2,x,y)
    const top = ray(80,.25), bottom = ray(80,h-.25)
    assert(top.split > 0 && top.split <= .22)
    assert.equal(top.split,bottom.split)
    assert.equal(top.ny,-bottom.ny)
    assert.equal(top.nx,0)
    assert.equal(ray(80,h/2),undefined)
    assert(top.bend>top.split && top.outside>0 && top.reflection>0)
    assert(top.split>ray(80,Math.min(h*.2,10)).split)
  }
})


test('lift, reflection and dispersion share the local surface at both ends', () => {
  for (const h of [26,34,46,74]) {
    let previous
    for (const lift of [0,.25,.5,.75,1]) {
      const left=facet(170,h,h/2,.25,h/2,lift)
      const right=facet(170,h,h/2,169.75,h/2,lift)
      assert.equal(left.nx,-right.nx)
      assert.equal(left.reflection,right.reflection)
      assert(left.reflection>0 && left.reflection<1)
      assert(left.outside>.25 && left.outside<=18)
      assert.equal(left.bend,right.bend)
      if(previous) {
        assert(left.bend>previous.bend)
        assert(left.outside>previous.outside)
        assert(left.split>previous.split)
      }
      assert.equal(facet(170,h,h/2,85,h/2,lift),undefined)
      previous=left
    }
  }
})

test('the returning colour can originate entirely outside a clear capsule', () => {
  const w=104, h=44, offset=20
  const data=new Uint8ClampedArray((w+offset*2)*4)
  const image={width:w+offset*2,height:1,data}
  const ray=facet(w,h,h/2,w-.5,h/2)
  const out=new Uint8ClampedArray(4)
  const x=offset+w-1
  function sample() {
    sampleGlass(image,transferTables(),out,0,x-ray.bend,0,ray.split,0,x+ray.outside,0,ray.reflection,0)
    return [...out]
  }
  assert.deepEqual(sample(),[0,0,0,0])
  for(let i=offset+w+8;i<image.width;i++)data[i*4]=255
  assert(sample()[0]>40)
  assert.equal(sample()[1],0)
  assert.equal(sample()[2],0)
})

test('directional highlights give way to an inner shadow then a clear face', () => {
  const light=(d,x,dark=false)=>rimLight(0,-1,d,x,dark)
  assert(light(.8,.12)>light(.8,.88))
  assert(light(.8,.12)>light(.8,.12,true))
  assert(light(2.2,.12)<0)
  assert.equal(light(5,.12),0)
  assert.equal(light(10,.88,true),0)
})

test('ink uses the luminance under its own line, with stable polarity and no tint',async()=>{
  const {readingLight}=await import('../dist/packages/components/basic/reading.js')
  const w=160,h=100, pixels=new Uint8ClampedArray(4*w*h)
  const scene={card:{left:30,top:50,width:w,height:h},source:{width:w,height:h,data:pixels},zoom:1,crop:0}
  const top={left:50,top:55,width:120,height:32}, bottom={...top,top:110}
  pixels.fill(220,0,2*w*h)
  pixels.fill(62,2*w*h)
  const original=pixels.slice()
  for(const [box,tone,value] of [[top,'black',220],[bottom,'white',62]]) {
    const sample=readingLight(scene,box)
    const luminance=((value/255+.055)/1.055)**2.4
    assert.equal(sample.tone,tone)
    assert.equal(sample.detail,false)
    assert(Math.abs(sample.floor-luminance)<.0001 && Math.abs(sample.peak-luminance)<.0001)
  }
  assert(readingLight(scene,{...top,height:85}).detail)
  assert.deepEqual(pixels,original)
  pixels.fill(117)
  for(const previous of ['black','white']) assert.equal(readingLight(scene,top,previous).tone,previous)
})

test('reading panels correct midtones even without distinct light and dark patches',async()=>{
  const {readingLight,panelLight}=await import('../dist/packages/components/basic/reading.js')
  const card={left:0,top:0,width:100,height:80}
  const source={width:100,height:80,data:new Uint8ClampedArray(4*100*80)}
  const scene={card,source,zoom:1,crop:0}
  for(const [level,tone,detail] of [[36,'white',false],[114,'white',true],[128,'black',true],[224,'black',false]]) {
    source.data.fill(level)
    const sample=readingLight(scene,card)
    assert.equal(sample.detail,false)
    assert.deepEqual(panelLight(sample),{tone,detail})
  }
})

test('native exposure estimates diffused light in CSS pixels at either backing density',async()=>{
  const {readingLight}=await import('../dist/packages/components/basic/reading.js')
  const card={left:0,top:0,width:100,height:80}
  for(const scale of [1,2]) {
    const width=100*scale,height=80*scale
    const data=new Uint8ClampedArray(4*width*height).fill(36)
    // One isolated highlight at the central sample. At 10px blur the
    // Gaussian centre weight is 16/36. Neighbours see dark artwork.
    const i=4*(40*scale*width+50*scale)
    data.fill(252,i,i+3)
    const scene={card,source:{width,height,data},zoom:1,crop:0}
    const sample=blur=>readingLight(scene,card,undefined,undefined,blur)
    assert(sample(0).peak>.96)
    const expected=((132/255+.055)/1.055)**2.4
    assert(Math.abs(sample(10).peak-expected)<.0001)
    assert.equal(sample(10).floor,sample(0).floor)
  }
})

test('background tone is monotone and does not recolour legible pixels',async()=>{
  const {opticalGain}=await import('../dist/apps/lab/backdrop-tone.js')
  for(const ink of ['black','white']) {
    let last=-1
    for(let i=0;i<=1024;i++) {
      const l=i/1024, gain=opticalGain(l,ink)
      const value=ink==='white' ? l*gain : 1-(1-l)*gain
      assert(value>last && gain>=0 && gain<=1)
      if(ink==='white') {
        if(l<=.045)assert.equal(gain,1)
        assert(value<=.16)
      } else {
        if(l>=.6)assert.equal(gain,1)
        assert(value>=.25)
      }
      last=value
    }
  }
})
