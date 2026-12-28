import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

const dock = '#C10 .vq-nav-dock'

// Measure the same slots before and after the card moves to the editor.
function metrics(bar) {
  return bar.evaluate(node => {
    const rect = el => el.getBoundingClientRect()
    const center = el => rect(el).left + rect(el).width / 2
    const middle = el => rect(el).top + rect(el).height / 2
    const selected = node.querySelector('a[aria-current]')
    const item = selected.querySelector('[data-vq-sample]')
    const face = node.querySelector('.vq-nav-face .vq-nav-print').children[Number(node.style.getPropertyValue('--vq-index'))]
    const glass = node.querySelector('.vq-nav-glass')
    const icon = item.querySelector('svg')
    const copy = face.querySelector('svg')
    return {
      height: rect(node).height,
      width: rect(node).width,
      pitch: rect(selected).width,
      slotHeight: rect(selected).height,
      iconY: middle(icon) - middle(selected),
      font: getComputedStyle(item).fontSize,
      copyFont: getComputedStyle(face).fontSize,
      drift: Math.max(Math.abs(center(icon) - center(selected)), Math.abs(center(copy) - center(icon)),
        Math.abs(center(glass) - center(selected)), Math.abs(middle(copy) - middle(icon))),
    }
  })
}

async function checkGeometry(bar, width) {
  const { drift, ...shape } = await metrics(bar)
  assert(drift < .2, 'The selected icon, projection and glass moved apart by ' + drift + 'px')
  assert(Math.abs(shape.width - width) < .1, 'The editor must preserve the dock width')
  assert(Math.abs(shape.pitch - (width - 20) / 4) < .1, 'The dock must have four equal slots')
  assert.deepEqual(shape, { height:62, width:shape.width, pitch:shape.pitch, slotHeight:54, iconY:-7,
    font:'10px', copyFont:'10px' })
}

async function checkLift(page, bar) {
  const item = bar.locator('a[aria-current]')
  await item.hover()
  await page.mouse.down()
  try {
    await page.waitForFunction(selector => {
      const style = document.querySelector(selector).style
      return style.getPropertyValue('--vq-lifted') === '1' && style.getPropertyValue('--vq-stretch') === '0'
    }, dock)
    const sample = item.locator('[data-vq-sample]')
    const glass = bar.locator('.vq-nav-glass')
    const { x, y, width, height } = await glass.boundingBox()
    const clip = { x:x+width/2-18, y:y+height/2-25, width:36, height:50 }
    // The dark outline must be fully hidden under the magnified blue artwork.
    const lifted = await page.screenshot({ clip })
    await sample.evaluate(node => { node.style.visibility = 'hidden' })
    const isolated = await page.screenshot({ clip })
    await sample.evaluate(node => node.style.removeProperty('visibility'))
    assert(lifted.equals(isolated), 'The source glyph shows through the lifted icon')
  } finally {
    await page.keyboard.press('Escape')
    await page.mouse.up()
  }
}

export async function check(page) {
  const bar = page.locator(dock)
  const width = (await bar.boundingBox()).width
  await page.locator('#lab-sidebar .lab-directory [href="#C10"]').click()
  await selectTier(page,'L1','Tab Bar preview')
  await checkGeometry(bar,width)
  await checkLift(page, bar)
  const field = page.locator('#lab-code')
  const source = JSON.parse(await field.inputValue())
  for (const width of [402,390,320]) {
    await page.setViewportSize({width,height:844})
    for (const index of [0,1,2,3]) {
      await field.fill(JSON.stringify({...source,index,items:['旅行相册','喜欢','个人中心','发现']}))
      await checkGeometry(bar,width-46)
      await bar.evaluate(node => { node.dir = 'rtl' })
      await checkGeometry(bar,width-46)
    }
  }
  const title = '我最近在旅途中拍摄的照片'
  await field.fill(JSON.stringify({...source,items:[title,'喜欢','我','发现']}))
  await checkGeometry(bar,274)
  await bar.getByRole('link',{name:title}).waitFor()
  await page.locator('#lab-restore').click()

  const list = page.locator('#C10 .vq-nav-scroll')
  await list.evaluate(el => { el.scrollTop = 135 })
  await page.locator(dock+'[data-compact]').waitFor()
  await page.locator('#lab-open').click()
  await page.locator('#lab-sidebar [data-group="-1"]').click()
  await page.locator('#C10 .lab-source').click()
  assert.equal(await list.evaluate(el => el.scrollTop),135)
  assert.equal((await bar.boundingBox()).width,48)
  await bar.locator('a:visible').click()
  await page.locator(dock+':not([data-compact])').waitFor()
  assert.equal(await list.evaluate(el => el.scrollTop),135)
}
