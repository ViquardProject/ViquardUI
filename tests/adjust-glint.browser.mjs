import assert from 'node:assert/strict'

// Compare two presses of one stationary control. A uniform tint or movement
// of the underlying value alone would also change the centre of the strip.
async function compare(page, first, second) {
  return page.evaluate(async urls => {
    const [a,b] = await Promise.all(urls.map(async url => {
      const image = new Image()
      image.src = url
      await image.decode()
      const context = document.createElement('canvas').getContext('2d')
      context.drawImage(image, 0, 0)
      return context.getImageData(0, 0, 64, 46).data
    }))
    let rim = 0, center = 0
    for (let y = 0, k = 0; y < 46; y++) for (let x = 0; x < 64; x++, k += 4) {
      const u = x - 31.5, v = y - 22.5
      const d = Math.hypot(Math.max(0, Math.abs(u) - 10), v)
      const delta = Math.abs(a[k]-b[k]) + Math.abs(a[k+1]-b[k+1]) + Math.abs(a[k+2]-b[k+2])
      if (d > 14 && d < 19.5 && delta > 18) rim++
      if (Math.abs(v) < 2 && Math.abs(u) < 10) center = Math.max(center, delta)
    }
    return { rim, center }
  }, [first,second].map(png => 'data:image/png;base64,' + png.toString('base64')))
}

async function sweep(page, id) {
  const thumb = page.locator('#' + id + ' .vq-adjust-thumb').first()
  await thumb.evaluate(n => n.scrollIntoView({block:'center', behavior:'instant'}))
  await page.clock.runFor(720)
  const {x,y,width,height} = await thumb.boundingBox()
  const cx = x + width/2, cy = y + height/2
  const clip = {x: Math.round(cx)-32, y: Math.round(cy)-23, width:64, height:46}
  const ray = () => thumb.evaluate(t => parseFloat(getComputedStyle(t,'::after').getPropertyValue('--vq-lens-ray')))
  async function hold(direction) {
    await page.mouse.move(cx + direction*width*.3,cy)
    await page.mouse.down()
    await page.clock.runFor(720)
    return { light:await ray(), png: id === 'C04' && await page.screenshot({clip,scale:'css'}) }
  }
  async function cancel() {
    await page.keyboard.press('Escape')
    await page.mouse.up()
    await page.clock.runFor(730)
  }
  const left = await hold(-1)
  await cancel()
  const right = await hold(1)
  assert(right.light - left.light > 10, id + ' did not respond to the point of contact')
  if (id === 'C04') {
    const result = await compare(page, left.png, right.png)
    console.log('Stationary slider', result)
    assert(result.rim > 10 && result.center < 9)
    await page.mouse.move(cx + 56,cy)
    await page.clock.runFor(32)
    const forward = await ray()
    await page.mouse.move(cx - 40,cy)
    await page.clock.runFor(32)
    const back = await ray()
    assert(forward > right.light && back < right.light)
    await page.clock.runFor(720)
    assert(Math.abs(await ray() - right.light) < .5, 'Resting highlights must stop')
  }
  await cancel()
  assert.equal(await thumb.locator('canvas').count(),0)
}

export async function check(page) {
  const now = Date.now()
  await page.clock.install({ time:new Date(now) })
  await page.clock.pauseAt(new Date(now + 1500))
  await page.reload()
  await page.clock.runFor(840)
  for (const tier of ['L1','L2']) {
    await page.locator('[data-grade=' + tier + ']').evaluate(button => button.click())
    await page.clock.runFor(750)
    for (const id of ['C03','C04','C05','C08']) await sweep(page,id)
    assert.equal(await page.locator('html').getAttribute('data-tier'),tier)
  }
}
