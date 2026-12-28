import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'

const pair = '#C37 .vq-union'
const wave = pair + ' [data-primary]'
const menu = pair + ' [aria-haspopup]'
const handle = pair + ' .vq-union-film:not([data-union-end])'
const settled = page => page.waitForSelector(pair+':not([data-union-moving],[data-union-hold])')
const value = page => page.locator('#C37 input[type=range]').inputValue()
const center = async node => {
  const rect = await node.boundingBox()
  return [rect.x + rect.width/2, rect.y + rect.height/2]
}
const near = (actual,expected) => assert(Math.abs(actual-expected)<1.3,actual+' vs '+expected)
const next = page => page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))
async function capture(page, name) {
  if (!process.argv.includes('--visual') && !process.env.VQ_CAPTURE) return
  mkdirSync('artifacts/liquid-pull',{recursive:true})
  const engine = page.context().browser().browserType().name()
  const {x,y,width,height} = await page.locator('#C37 .lab-pair-head').boundingBox()
  await page.screenshot({path:'artifacts/liquid-pull/union-'+engine+'-'+name+'.png',clip:{x,y,width,height}})
}

async function direct(page,sign=1) {
  const [x,y] = await center(page.locator(wave))
  const anchor = await center(page.locator(menu))
  await page.mouse.move(x,y)
  await page.mouse.down()
  const name = sign === 1 ? 'desktop' : 'rtl'
  await page.mouse.move(x-sign*14,y+4)
  await next(page)
  const neck = Number(await value(page))
  assert(neck > 40 && neck < 66,'Expected connected glass, got '+neck)
  const [short] = await center(page.locator(wave))
  assert.equal(await page.locator(wave).evaluate(el=>getComputedStyle(el).backgroundColor),
    'rgba(0, 0, 0, 0)','A rectangular or circular button fill breaks the shared glass surface')
  assert.match(await page.locator(handle).evaluate(n=>n.style.clipPath),/^path\(/)
  await capture(page,name+'-neck')
  await page.mouse.move(x-sign*104,y+41,{steps:6})
  await next(page)
  const [a,b] = await center(page.locator(wave))
  const travel = (x-a)*sign
  assert(travel>35 && travel<60 && travel/104 < (x-short)*sign/14,
    'Long pulls must give way less than short pulls')
  near(b-y,travel*41/104)
  const [u,v] = await center(page.locator(handle))
  near(u,a)
  near(v,b)
  assert.equal(await value(page),'100')
  assert.deepEqual(await center(page.locator(menu)),anchor)
  assert.equal(await page.locator('#C37 [role=menu]').isVisible(),false)
  await page.waitForTimeout(225)
  const strain = await page.locator(handle).evaluate(el=>{
    const m = new DOMMatrixReadOnly(getComputedStyle(el).transform)
    return {xx:Math.abs(m.a),yy:m.d,area:Math.abs(m.a*m.d-m.b*m.c)}
  })
  assert(strain.xx>1.05 && strain.yy<.96 && Math.abs(strain.area-1)<.005,
    'The held cap should stay elongated at rest: '+JSON.stringify(strain))
  await capture(page,name+'-drag')
  await page.mouse.up()
  await settled(page)
  assert.equal(await value(page),'0','release must restore the joined setting without triggering a click')
  near((await center(page.locator(wave)))[0],x)
  await capture(page,name+'-joined')
  await page.locator(wave).click()
  await settled(page)
  assert.equal(await value(page),'100')
  await capture(page,name+'-split')
  const start = await center(page.locator(wave))
  await page.mouse.move(...start)
  await page.mouse.down()
  await page.mouse.move(start[0]+sign*21,start[1])
  await next(page)
  assert.equal(await value(page),'100','Pushing a separated control towards its neighbour must keep the gap')
  assert(await page.locator(pair).evaluate(el=>el.hasAttribute('data-split')))
  const pushed = await page.locator(wave).boundingBox()
  const fixed = await page.locator(menu).boundingBox()
  assert(sign > 0 ? pushed.x+pushed.width < fixed.x : fixed.x+fixed.width < pushed.x)
  await page.mouse.up()
  await settled(page)
  assert.equal(await value(page),'100','release must restore the separated setting')
  near((await center(page.locator(wave)))[0],start[0])
  await page.locator(wave).click()
  await settled(page)
  assert.equal(await value(page),'0')
  assert.deepEqual(await center(page.locator(menu)),anchor)
}

async function cancel(page) {
  const input = page.locator('#C37 [type=range]')
  await input.evaluate(el=>{el.value='42';el.dispatchEvent(new Event('input',{bubbles:true}))})
  const clip = await page.locator(handle).evaluate(n=>n.style.clipPath)
  for (const mode of ['release','Escape','blur','disable','lost']) {
    const [x,y] = await center(page.locator(wave))
    await page.mouse.move(x,y)
    await page.mouse.down()
    await page.mouse.move(x-70,y+18)
    await next(page)
    assert.equal(await value(page),'100')
    if (mode === 'Escape') await page.keyboard.press('Escape')
    if (mode === 'blur') await page.evaluate(()=>window.dispatchEvent(new Event('blur')))
    if (mode === 'disable') await page.locator(wave).evaluate(el=>{el.disabled=true})
    if (mode === 'lost') await page.locator(wave).evaluate(el=>{
      el.dispatchEvent(new PointerEvent('lostpointercapture',{pointerId:window.lastId,bubbles:true}))
    })
    await page.mouse.up()
    await settled(page)
    assert.equal(await value(page),'42',mode+' must restore the previous scrubbed value')
    await page.locator(wave).evaluate(el=>{el.disabled=false})
    assert.equal(await page.locator(handle).evaluate(n=>n.style.clipPath),clip)
  }
  await page.locator(wave).press('Enter')
  await settled(page)
  assert.equal(await value(page),'100')
  await page.locator(wave).press('Space')
  await settled(page)
  assert.equal(await value(page),'0')
}

async function reverse(page) {
  const button = page.locator(wave)
  const epoch = new Date()
  await page.clock.install({ time:epoch })
  await page.clock.pauseAt(new Date(+epoch+1200))
  await page.reload()
  await button.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.locator('#C37 [data-gap="0"]').evaluate(b=>b.click())
  await page.clock.runFor(650)
  await page.clock.runFor(64)
  const [x,y] = await center(button)
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x-162,y+52)
  await page.clock.runFor(32)
  await page.mouse.move(x-10,y+1)
  await page.clock.runFor(32)
  assert(Number(await value(page))<50,'Reversing the same drag must restore the bridge')
  await page.mouse.move(x-218,y+20)
  await page.clock.runFor(32)
  // Regrab mid-flight at a known frame with native pointer capture.
  await page.mouse.up()
  await page.clock.runFor(48)
  const [left,top] = await center(button)
  assert(left > x-218 && left < x-40)
  await page.mouse.move(left,top)
  await page.mouse.down()
  assert.equal(await page.locator(pair+'[data-union-hold]').count(),1)
  await page.mouse.move(left+7,top)
  await page.clock.runFor(260)
  near((await center(button))[0],left+7)
  assert.equal(await value(page),'100')
  await page.mouse.up()
  await page.clock.runFor(208)
  const [overshoot] = await center(button)
  assert(overshoot>x+1 && overshoot<x+6,'The moving end should rebound just past home: '+(overshoot-x))
  await page.clock.runFor(400)
  assert.equal(await page.locator(pair+'[data-union-moving]').count(),0)
  assert.equal(await value(page),'0')
  near((await center(button))[0],x)
  near((await center(button))[1],y)
  await button.evaluate(el=>el.click())
  await page.clock.runFor(352)
  const [split] = await center(button)
  await page.mouse.move(split,y)
  await page.mouse.down()
  await page.mouse.move(split-300,y)
  await page.clock.runFor(260)
  await page.mouse.up()
  await page.clock.runFor(208)
  const cap = await page.locator(handle).boundingBox()
  const gap = (await page.locator(menu).boundingBox()).x - cap.x - cap.width
  assert(gap>0 && gap<7,'Rebound should narrow the gap without overlapping the stationary cap: '+gap)
  await page.clock.runFor(400)
  assert.equal(await value(page),'100')
  near((await center(button))[0],split)
}

async function optics(page) {
  await page.locator(handle+' canvas').waitFor()
  const transmission = () => page.locator(handle+' canvas').evaluate(el=>Number(getComputedStyle(el).opacity))
  const resting = await transmission()
  assert(resting >= .88, 'The photograph must remain visible at rest')
  async function cover(ramp) {
    await page.locator('.lab-pair-water').evaluate(async (img,ramp) => {
      let url = document.getElementById('art-coast').textContent
      if (ramp) {
        // Match the cover's rendered dimensions so one level of red
        // measures one CSS pixel even when the file list sets its height.
        const box=img.getBoundingClientRect()
        const source=document.createElement('canvas')
        source.width=Math.round(box.width)
        source.height=Math.round(box.height)
        const ctx=source.getContext('2d')
        for (let y=0;y<source.height;y++) {
          ctx.fillStyle='rgb('+y+',0,0)'
          ctx.fillRect(0,y,source.width,1)
        }
        url=source.toDataURL()
      }
      // Decoding and dispatching load are separate steps. The latter
      // invalidates the projection and schedules a new surface.
      const stop = new AbortController()
      try {
        const loaded = new Promise((resolve, reject) => {
          img.addEventListener('load', resolve, { signal:stop.signal })
          img.addEventListener('error', () => reject(new Error('Projection image failed')), { signal:stop.signal })
        })
        img.src=url
        await Promise.all([loaded,img.decode()])
      } finally {
        stop.abort()
      }
    },ramp)
    await next(page)
    await page.locator(handle+' canvas').waitFor()
  }
  await cover(true)
  const result = await page.locator(handle+' canvas').evaluate(el=>{
    const ctx = el.getContext('2d')
    const x = Math.round(el.width*.25)
    const sample = y => {
      const [r,g]=ctx.getImageData(x,y,1,1).data
      return r-g
    }
    return {top:sample(2),center:sample(Math.floor(el.height/2)),bottom:sample(el.height-3)}
  })
  near(result.center,32)
  assert(result.top > 20 && result.bottom < 44,JSON.stringify(result))
  const [x,y] = await center(page.locator(wave))
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x-116,y+47)
  await next(page)
  assert(await transmission() > resting, 'Pulling the lens should reveal more of the picture')
  const heights = await page.locator(pair+' canvas').evaluateAll(nodes=>nodes.map(el=>{
    const [r,g] = el.getContext('2d').getImageData(el.width/2,el.height/2,1,1).data
    return r-g
  }))
  const [,held] = await center(page.locator(wave))
  assert(held-y>10 && held-y<40)
  near(heights[0],32+held-y)
  near(heights[1],32)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  await settled(page)
  await cover(false)
}

export async function check(page) {
  await page.locator('#C37').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.locator('[data-grade=L1]').evaluate(el=>el.click())
  await page.locator(wave).evaluate(el=>el.addEventListener('pointerdown',e=>{window.lastId=e.pointerId}))
  assert.equal(await value(page),'100')
  await page.locator('#C37 [data-gap="0"]').click()
  await settled(page)
  await page.locator(handle+' canvas').waitFor()
  await direct(page)
  await cancel(page)
  await optics(page)
  await page.setViewportSize({width:390,height:844})
  await page.locator('#C37').evaluate(el=>{el.dir='rtl';el.scrollIntoView({block:'center',behavior:'instant'})})
  await next(page)
  await direct(page,-1)
  const [x,y] = await center(page.locator(wave))
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x+82,y+26)
  await next(page)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('html[data-tier=L0]')
  await page.mouse.up()
  assert.equal(await value(page),'0')
  near((await center(page.locator(wave)))[0],x)
  assert.equal(await page.locator(pair+' canvas').count(),0)
  assert.equal(await page.locator(pair+'[data-union-moving]').count(),0)
  await page.locator('#C37 .lab-reset').evaluate(b=>b.click())
  assert.equal(await value(page),'100')
  assert.equal(await page.locator(pair+' button').count(),2)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.setViewportSize({width:1360,height:930})
  await reverse(page)
}
