import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

// Compare the rendered lens against an independent, flat placement of the
// same square artwork. A tinted plate or a shifted copy fails these checks.
async function optics(photo) {
  const img = photo.querySelector('img')
  await img.decode()
  // The flat reference assumes a square cover. Wait for both the photo
  // slide and the column's non-uniform entrance scale to settle.
  const moving = [photo.closest('.var-example'),photo.querySelector('.var-frame')]
  await Promise.allSettled(moving.flatMap(el => el.getAnimations().map(a => a.finished)))
  for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame)
  const lens = photo.querySelector('[data-photo-glass]')
  const {width:w,height:h} = lens
  const box = lens.getBoundingClientRect(), image = img.getBoundingClientRect()
  const ref = document.createElement('canvas')
  ref.width = w
  ref.height = h
  const ctx = ref.getContext('2d')
  const side = image.width
  ctx.drawImage(img,(image.left-box.left)*w/box.width,
    (image.top + (image.height-side)/2 - box.top)*h/box.height,side*w/box.width,side*h/box.height)
  const flat = ctx.getImageData(0,0,w,h).data
  const actual = lens.getContext('2d').getImageData(0,0,w,h).data
  const r = h/2, sums = [0,0,0], counts = [0,0,0]
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x+.5 - Math.max(r,Math.min(w-r,x+.5))
    const d = Math.hypot(dx,y+.5-r) / r
    if (d > 1 || (d > .42 && d < .84)) continue
    const band = d < .5 ? 0 : Math.abs(dx) > .3*r ? 2 : 1
    for (let c = 0; c < 3; c++) {
      const offset = 4*(y*w+x)+c
      sums[band] += Math.abs(flat[offset] - actual[offset])
      counts[band]++
    }
  }
  const [center,rim,cap] = sums.map((value,i) => value / counts[i])
  return {center,rim,cap,art:img.dataset.art,pixels:w*h,scale:document.documentElement.dataset.tier}
}

async function measure(photo, art) {
  await photo.locator('[data-photo-glass]').waitFor()
  const sample = await photo.evaluate(optics)
  const {center,rim,cap,pixels,scale} = sample
  assert.equal(sample.art,art)
  assert(center < 8 && rim > 8 && rim > center*1.5 && cap > 2,JSON.stringify(sample))
  assert(pixels <= (scale === 'L2' ? 20000 : 9000))
  return sample
}

async function drag(page, column, photo) {
  const rail = column.locator('.var-zoom .vq-adjust-path')
  await rail.scrollIntoViewIfNeeded()
  const {x,y,width,height} = await rail.boundingBox()
  await page.mouse.move(x+1,y+height/2)
  await photo.evaluate(el => {
    // Count geometry queries on the supplied cover, not the slider's hit box.
    const nodes = [...el.querySelectorAll('.var-frame,.var-frame img,.vq-toolgroup')]
    let reads = 0
    for (const node of nodes) {
      const rect = node.getBoundingClientRect
      node.getBoundingClientRect = function() { reads++; return rect.call(this) }
    }
    el.finishZoom = () => {
      for (const node of nodes) delete node.getBoundingClientRect
      delete el.finishZoom
      return reads
    }
  })
  await page.mouse.down()
  await page.mouse.move(x+width+10,y+height/2,{steps:12})
  try {
    await page.waitForFunction(() => document.querySelector('.var-example[data-size=large] input[type=range]').value === '200')
    const reads = await photo.evaluate(el => el.finishZoom())
    assert(reads <= 2, 'Cover geometry should remain stable across zoom samples. Reads ' + reads)
    // The pressure monitor can release the lens mid-drag. Check the fallback
    // first, then sample L1 at the same zoom while the pointer is still down.
    if (await page.locator('html').getAttribute('data-tier') === 'L0') {
      await staticToolbar(photo)
      await selectTier(page,'L1','photo zoom optics')
    }
    assert.equal((await measure(photo,'coast')).scale,'L1')
  } finally {
    await page.mouse.up()
  }
}

async function staticToolbar(photo) {
  await photo.locator('[data-photo-glass]').waitFor({state:'detached'})
  assert.equal(await photo.locator('button:visible').count(),4)
  assert(await photo.locator('.vq-toolgroup').evaluate(group => {
    const style = getComputedStyle(group)
    return style.backgroundColor !== 'rgba(0, 0, 0, 0)' &&
      (style.backdropFilter || style.webkitBackdropFilter || 'none') === 'none'
  }), 'The L0 photo toolbar needs a visible surface without live blur')
}

async function safety(page, photo) {
  const glass = photo.locator('[data-photo-glass]')
  await photo.evaluate(el => el.setAttribute('data-private',''))
  await glass.waitFor({state:'detached'})
  await photo.evaluate(el => el.removeAttribute('data-private'))
  await glass.waitFor()
  for (const name of ['实色','轻量','玻璃']) {
    await page.locator('.var-material').getByRole('radio',{name}).click()
    await glass.waitFor({state:name === '玻璃' ? 'visible' : 'detached'})
  }
  await page.locator('[data-grade=L0]').click()
  await staticToolbar(photo)
  await page.locator('[data-grade=L1]').click()
  await glass.waitFor()
  await page.locator('#lab-options').click()
  for (const id of ['solid','contrast','reduce']) {
    await page.locator('#lab-' + id).check()
    await glass.waitFor({state:'detached'})
    await page.locator('#lab-' + id).uncheck()
    await glass.waitFor()
  }
  await page.keyboard.press('Escape')
}

export async function check(page) {
  await page.locator('#lab-sidebar [data-scene=variants]').click()
  const column = page.locator('.var-example[data-size=large]')
  const photo = column.locator('.var-photo')
  const night = await measure(photo,'night')
  assert.equal(night.scale,'L1')
  assert.equal(await page.locator('.var-photo [data-photo-glass]').count(),3)
  assert.equal(await photo.locator('button').count(),4)
  await photo.locator('[data-tool=next]').click()
  await measure(photo,'coast')
  await drag(page,column,photo)
  await column.locator('.vq-adjust-segments').getByRole('radio',{name:'黑白'}).click()
  await photo.locator('[data-photo-glass][data-tone="2"]').waitFor()
  assert(await photo.evaluate(el => getComputedStyle(el.querySelector('img')).filter ===
    getComputedStyle(el.querySelector('[data-photo-glass]')).filter))
  await safety(page,photo)
  await page.locator('#lab-theme').click()
  await page.locator('#var-tools [data-tool=large]').click()
  // Switch layout before requesting enhanced optics for the focused cover.
  await page.locator('[data-grade=L2]').click()
  const focused = await measure(photo,'coast')
  assert.equal(focused.scale,'L2')
  assert(focused.cap > 14,JSON.stringify(focused))
  assert.equal(await page.locator('.var-photo [data-photo-glass]').count(),1)
  await page.setViewportSize({width:390,height:844})
  await measure(photo,'coast')
  const lens = await photo.locator('[data-photo-glass]').elementHandle()
  const writes = await lens.evaluate(async canvas => {
    let count = 0
    const ctx = canvas.getContext('2d'), original = ctx.putImageData
    ctx.putImageData = function(...args) { count++; return original.apply(this,args) }
    window.scrollBy(0,45)
    await new Promise(resolve => setTimeout(resolve,250))
    ctx.putImageData = original
    return count
  })
  assert.equal(writes,0,'A page scroll moves the cover and its lens together')
  await page.locator('#lab-open').click()
  await page.locator('#lab-sidebar [data-group="-1"]').click()
  await page.locator('.var-studio').waitFor({state:'detached'})
  assert(await lens.evaluate(el => !el.parentElement))
}
