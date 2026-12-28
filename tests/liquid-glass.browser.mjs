import assert from 'node:assert/strict'

const lens = '#lab-lens'
// The two opaque SVGs are identical all the way to 1.12 radii. Only
// reflected rays can see the red patch. The test never reads WebGL state.
async function capture(page,red) {
  await page.evaluate(async enabled => {
    const el = document.querySelector('#lab-art')
    const {width:w,height:h} = el.getBoundingClientRect()
    const box = document.querySelector('#lab-lens').getBoundingClientRect()
    const r = box.width/2, x = box.x+r, y = box.y+r
    const col = enabled ? '#ff0000' : '#303030'
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">
      <rect width="100%" height="100%" fill="#303030"/>
      <rect x="${x+1.12*r}" y="${y-.7*r}" width="${r*.88}" height="${1.4*r}" fill="${col}"/></svg>`
    el.src = 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
    await el.decode()
    await new Promise(requestAnimationFrame)
  },red)
  await page.locator(lens+' canvas').waitFor()
  const clip = await page.locator(lens).boundingBox()
  return 'data:image/png;base64,' + (await page.screenshot({clip})).toString('base64')
}

async function difference(page, baseline, outside) {
  return page.evaluate(async urls => {
    const frames = await Promise.all(urls.map(async url => {
      const img = new Image()
      img.src = url
      await img.decode()
      const board = document.createElement('canvas')
      board.width = img.width
      board.height = img.height
      const ctx = board.getContext('2d')
      ctx.drawImage(img,0,0)
      return ctx.getImageData(0,0,img.width,img.height)
    }))
    const [{width:w,height:h,data:before},{data:after}] = frames
    let hits = 0, other = 0, peak = 0
    for (let i=0;i<w*h;i++) {
      const x = ((i%w)+.5)*2/w-1, y = (Math.floor(i/w)+.5)*2/h-1
      const r = Math.hypot(x,y)
      const change = after[4*i] - before[4*i]
      if (r<.82 || x<0) other = Math.max(other,Math.abs(change))
      if (r>.91 && r<.996 && x>.7 && change>14) {
        hits++
        peak = Math.max(peak,change)
      }
    }
    return {hits,other,peak}
  }, [baseline,outside])
}

export async function check(page) {
  await page.locator('#lab-showcase').click()
  await page.locator(lens+' canvas').waitFor()
  await page.locator('#lab-letter').click()
  const stats = await difference(page,await capture(page,false),await capture(page,true))
  console.log('Exterior light isolated',stats)
  assert(stats.hits > 32 && stats.peak > 35 && stats.other <= 2)
  await page.locator('button[data-mode="1"]').click()
  await page.locator('[data-plate="3"]').click()
  await page.locator(lens+' canvas').waitFor()
  await page.locator('button[data-mode="2"]').click()
  await page.locator('#lab-duo canvas').first().waitFor()
  assert.equal(await page.locator(lens+' canvas').count(),0)
  await page.keyboard.press('Escape')
  await page.locator('#lab-viewer').waitFor({state:'hidden'})
  await page.waitForSelector('html[data-tier="L1"]')
  assert(await page.locator('#lab-hero').isHidden())
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('html[data-tier="L0"]')
  await page.locator('#lab-showcase').click()
  assert.equal(await page.locator('#lab-viewer canvas').count(),0)
  assert(await page.locator('#lab-detail').isDisabled())
  await page.locator('#lab-exit').click()
}
