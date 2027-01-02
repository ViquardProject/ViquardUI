import assert from 'node:assert/strict'
import { retained } from './retained-glass.mjs'
import { selectTier } from './motion-setup.mjs'

const wait = (page, frames = 3) => page.evaluate(async count => {
  while (count--) await new Promise(requestAnimationFrame)
}, frames)
const grade = (page,tier) => page.locator('[data-grade=' + tier + ']').evaluate(el => el.click())

// Measure only the temporary projection. Use red ink on a real fixture
// label to distinguish a displaced glyph from a change in background tint.
function read(canvas) {
  return canvas.evaluate(el => {
    const { width:w, height:h } = el
    const data = el.getContext('2d').getImageData(0,0,w,h).data
    const box = el.getBoundingClientRect()
    let edge = 0, inside = 0, sharp = 0
    const redness = i => (data[i*4] - Math.max(data[i*4+1],data[i*4+2])) * data[i*4+3] / 255
    for (let i = 0; i < w*h; i++) {
      const y = (Math.floor(i/w)+.5)/h * box.height
      const x = (i%w+.5)/w * box.width
      const contrast = redness(i)
      if (Math.min(y,box.height-y,x,box.width-x) < 9) edge = Math.max(contrast,edge)
      else {
        inside = Math.max(contrast,inside)
        if (Math.min(y,box.height-y,x,box.width-x) > 16) {
          sharp = Math.max(sharp,Math.abs(contrast-redness(i-1)),Math.abs(contrast-redness(i-w)))
        }
      }
    }
    return { edge,inside,sharp,area:w*h }
  })
}

async function setting(page) {
  await page.setViewportSize({width:390,height:810})
  await page.locator('#lab-options').click()
  const surface = page.locator('#lab-settings > [data-setting-glass]')
  const cell = page.locator('#C18 tbody tr:first-child td:nth-child(2)')
  await page.locator('#lab-settings').evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)))
  await cell.evaluate(el => {
    el.style.cssText = 'color:rgb(245,0,0);font-weight:700'
    const row = el.getBoundingClientRect()
    const box = document.querySelector('#lab-settings').getBoundingClientRect()
    scrollBy(0,row.top + row.height/2 - box.bottom + 7)
  })
  await wait(page)
  const edge = await read(surface)
  console.log('Nested table rim',edge)
  assert(edge.area <= 44000 && edge.edge > 12 && edge.inside < edge.edge / 2)
  const list = page.locator('#C18 [data-vq-reflect]')
  await list.evaluate(el => { el.scrollTop = 53 })
  await wait(page)
  const clipped = await read(surface)
  assert(clipped.edge < 3 && clipped.inside < 3, 'A row behind the sticky heading must leave the settings projection')
  await list.evaluate(el => { el.scrollTop = 0 })
  await wait(page)
  assert((await read(surface)).edge > 12)
  await cell.evaluate(el => el.toggleAttribute('data-private',true))
  await wait(page)
  assert((await read(surface)).edge < 3,'Private cells must disappear even when scrolling has stopped')
  await cell.evaluate(el => el.removeAttribute('data-private'))
  await page.evaluate(() => scrollBy(0,78))
  await wait(page)
  const centre = await read(surface)
  console.log('Diffuse label',centre)
  assert(centre.edge < 3 && centre.inside > 1 && centre.inside < edge.edge / 2 && centre.sharp < 7)
  await grade(page,'L2')
  await wait(page)
  assert((await read(surface)).area <= 92000)
  await page.locator('#lab-solid').check()
  await surface.waitFor({state:'detached'})
  await page.locator('#lab-solid').uncheck()
  await surface.waitFor()
  await page.keyboard.press('Escape')
  await surface.waitFor({state:'detached'})
}

async function shell(page) {
  await grade(page,'L1')
  await page.locator('#C09 [role=tab]').last().evaluate(el => {
    const source = el.querySelector('[data-vq-sample]')
    source.style.color = 'rgb(245,0,0)'
    const box = document.querySelector('.lab-display').getBoundingClientRect()
    const text = source.getBoundingClientRect()
    scrollBy(0,text.top + text.height/2 - box.top - 6)
  })
  await wait(page,2)
  const surface = page.locator('.lab-toolbar > [data-tool-glass]')
  const values = await surface.evaluate(canvas => {
    const { width:w,height:h } = canvas
    const rect = canvas.getBoundingClientRect()
    const data = canvas.getContext('2d').getImageData(0,0,w,h).data
    const tool = document.querySelector('.lab-display').getBoundingClientRect()
    const title = document.querySelector('#lab-title').getBoundingClientRect()
    let red = 0, through = 0
    for (let i = 0; i < w*h; i++) {
      const x = rect.left + (i%w+.5)/w * rect.width, y = rect.top + (Math.floor(i/w)+.5)/h * rect.height
      if (x > title.left && x < title.right && y > title.top && y < title.bottom && data[i*4+3]) through++
      if (x > tool.left && x < tool.right && y > tool.top && y < tool.top + 8 &&
        data[i*4]-data[i*4+1] > 45 && data[i*4+3] > 10) red++
    }
    return {red,through,area:w*h}
  })
  console.log('Toolbar',values)
  assert(values.red > 0 && values.through === 0 && values.area <= 32000)
  await retained(surface)
  await page.locator('.lab-display').dispatchEvent('pointerdown')
  assert(await surface.isVisible(),'Touching a sticky control must keep the same projection')
  await grade(page,'L0')
  await page.evaluate(() => scrollBy(0,31))
  await wait(page)
  assert.equal(await surface.count(),0)
}

async function drawer(page) {
  await page.setViewportSize({width:390,height:360})
  await grade(page,'L1')
  await page.locator('#lab-open').click()
  const panel = page.locator('.lab-side-panel')
  const glass = panel.locator(':scope > [data-setting-glass]')
  await panel.evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)))
  const verify = async () => {
    const r = await glass.evaluate(el => {
      const box = el.getBoundingClientRect()
      const port = el.parentElement.getBoundingClientRect()
      return { x:box.left-port.left,y:box.top-port.top,width:box.width,height:box.height,portWidth:port.width,
        area:el.width*el.height,hidden:el.ariaHidden,events:getComputedStyle(el).pointerEvents }
    })
    assert(Math.abs(r.x) <= 1 && Math.abs(r.y) <= 1 && Math.abs(r.width-r.portWidth) <= 1 && r.height >= 359,JSON.stringify(r))
    assert(r.area <= 44000 && r.hidden === 'true' && r.events === 'none')
  }
  await verify()
  const directory = panel.locator(':scope > nav')
  const offset = await directory.evaluate(el => { el.scrollTop = 85; return el.scrollTop })
  assert(offset > 0)
  await wait(page)
  assert.equal(await panel.evaluate(el => el.scrollTop), 0)
  assert(await panel.locator('#lab-tiers').evaluate(el=>el.getBoundingClientRect().bottom<=innerHeight))
  await verify()
  const reused = await glass.evaluate(canvas => {
    document.querySelector('#lab-close').click()
    document.querySelector('#lab-open').click()
    return canvas.isConnected && document.activeElement === document.querySelector('#lab-close')
  })
  assert(reused, 'An interrupted drawer close must preserve the live surface and restore focus')
  await wait(page)
  assert.equal(await panel.evaluate(el => el.scrollTop), 0)
  assert.equal(await directory.evaluate(el => el.scrollTop), 0)
  await verify()
  await grade(page,'L0')
  await glass.waitFor({state:'detached'})
  await grade(page,'L1')
  await verify()
  await page.keyboard.press('Escape')
  await glass.waitFor({state:'detached'})
  await page.setViewportSize({width:390,height:810})
}

// Check the compositor as well as the optical buffer. Reverse stripes both
// behind the sticky heading and on the exposed continuation of the same row.
async function sticky(page) {
  await grade(page,'L1')
  const list = page.locator('#C18 [data-vq-reflect]')
  await list.evaluate(el => {
    el.scrollIntoView({block:'center',behavior:'instant'})
    el.scrollTop = 28
    el.querySelector('tbody tr').style.background = 'repeating-linear-gradient(90deg,#000 0 4px,#fff 4px 8px)'
  })
  await wait(page)
  await retained(page.locator('#C18 .vq-nav-reflection canvas'))
  const box = await list.boundingBox()
  const clip = {x:Math.round(box.x)+4,y:Math.round(box.y)+9,width:Math.floor(box.width)-8,height:44}
  const frame = async () => 'data:image/png;base64,' + (await page.screenshot({clip})).toString('base64')
  const before = await frame()
  await list.evaluate(el => { el.querySelector('tbody tr').style.backgroundPosition = '4px 0' })
  const result = await page.evaluate(async urls => {
    const [a,b] = await Promise.all(urls.map(async url => {
      const img = new Image()
      img.src = url
      await img.decode()
      const c = document.createElement('canvas')
      c.width = img.width
      c.height = img.height
      const ctx = c.getContext('2d')
      ctx.drawImage(img,0,0)
      return ctx.getImageData(0,0,c.width,c.height)
    }))
    const difference = start => {
      let sum = 0
      for (let i = 0; i < a.width*8; i++) {
        const p = 4 * (start * a.width + i)
        sum += Math.abs(a.data[p] - b.data[p])
      }
      return sum / (a.width*8)
    }
    return {behind:difference(1),exposed:difference(35)}
  },[before,await frame()])
  assert(result.behind < 5 && result.exposed > 120,JSON.stringify(result))
}

async function player(page) {
  await grade(page,'L1')
  await page.locator('#lab-theme').click()
  const list = page.locator('#C16 [data-vq-reflect]')
  await list.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  const pixels = await list.evaluate(async el => {
    let maximum = 0
    for (const y of [6,17,28]) {
      el.scrollTop = y
      el.dispatchEvent(new Event('scroll'))
      await new Promise(requestAnimationFrame)
      const canvas = el.parentElement.querySelector('.vq-nav-reflection canvas')
      if (!canvas) continue
      const rect = canvas.getBoundingClientRect()
      const pane = el.parentElement.querySelector('.vq-track-tabs').getBoundingClientRect()
      const {width:w,height:h} = canvas
      const data = canvas.getContext('2d').getImageData(0,0,w,h).data
      let lit = 0
      for (let i = 0; i < w*h; i++) {
        const py = rect.top + (Math.floor(i/w)+.5)/h * rect.height
        if (py > pane.top && py < pane.bottom && data[i*4] > 160 && data[i*4+3] > 40) lit++
      }
      maximum = Math.max(maximum,lit)
    }
    return maximum
  })
  assert(pixels > 4,'Both the lower tab bar and the separate playback strip must refract the track list')
  await list.evaluate(el => { el.dataset.private = ''; el.scrollTop = 37 })
  await wait(page)
  assert.equal(await page.locator('#C16 .vq-nav-reflection canvas').count(),0)
}

async function fixedPopover(page) {
  await page.setViewportSize({width:1314,height:737})
  await selectTier(page,'L1','fixed volume popover')
  await page.locator('.lab-nav[data-scene=music]').click()
  await page.locator('.song-cover img').evaluateAll(images => Promise.all(images.map(img => img.decode())))
  await page.locator('.song-panel [data-tool=volume]').click()
  const panel = page.locator('#music-volume')
  await panel.evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)))
  const image = () => panel.evaluate(el => el.style.getPropertyValue('--vq-environment'))
  // The backdrop can still be on its live canvas when the opening animation
  // finishes. Observe the hand-off before comparing the two settled images.
  await page.waitForFunction(() => document.documentElement.dataset.tier !== 'L1' ||
    !!document.querySelector('#music-volume').style.getPropertyValue('--vq-environment'))
  assert.equal(await page.locator('html').getAttribute('data-tier'),'L1','Volume projection lost its active tier')
  const initial = await image()
  assert.match(initial,/data:image\/png/)
  // Read the transient layer in the frame we are testing. A second
  // browser round trip can outlive the entire 125 ms hand-off to PNG.
  const liveLayers = await panel.evaluate(async el => {
    scrollBy(0,135)
    await new Promise(requestAnimationFrame)
    await new Promise(requestAnimationFrame)
    return el.querySelectorAll('[data-pane-glass]').length
  })
  const layer = panel.locator('[data-pane-glass]')
  assert.equal(liveLayers,1,'The stationary popover needs fresh pixels while its background moves')
  await layer.waitFor({state:'detached'})
  assert.notEqual(await image(),initial)
  await page.locator('#lab-solid').evaluate(el => el.click())
  await wait(page)
  assert.equal(await image(),'')
  await page.locator('#lab-solid').evaluate(el => el.click())
  await wait(page)
  assert.match(await image(),/data:image\/png/)
  await retained(page.locator('.lab-toolbar > [data-tool-glass]'))
  const idle = await page.evaluate(async () => {
    const original = window.requestAnimationFrame
    let count = 0
    window.requestAnimationFrame = f => { count++; return original.call(window,f) }
    await new Promise(resolve => setTimeout(resolve,200))
    window.requestAnimationFrame = original
    return count
  })
  assert.equal(idle,0,'Settled glass must not leave an animation loop running')
  await page.keyboard.press('Escape')
  await grade(page,'L2')
  await wait(page)
  const strip = page.locator('.song-panel')
  const native = await strip.evaluate(el => el.hasAttribute('data-live'))
  await page.evaluate(() => scrollBy(0,95))
  await wait(page,2)
  const layer2 = strip.locator('[data-player-glass]')
  const pixels = await layer2.evaluate(el => {
    const {width,height} = el
    const ctx = el.getContext('2d')
    return { area:width*height,centre:ctx.getImageData(width/2,height/2,1,1).data[3] }
  })
  assert(pixels.area <= 36000 && (native ? !pixels.centre : pixels.centre > 0))
  await retained(layer2)
  await grade(page,'L0')
  await layer2.waitFor({state:'detached'})
}

export async function check(page) {
  await setting(page)
  await shell(page)
  await drawer(page)
  await sticky(page)
  await player(page)
  await fixedPopover(page)
}
