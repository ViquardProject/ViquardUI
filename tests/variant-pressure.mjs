import assert from 'node:assert/strict'
import { checkTiers } from './tier-history.mjs'
import { details, cancelSheet } from './layer-variants.browser.mjs'
import { collection, reorder } from './collection-variants.browser.mjs'

// The functional suite also samples a paused CSS transition. Exercise
// uninterrupted input on the real display clock here, without seeking.
async function pull(page) {
  await page.setViewportSize({width:390,height:844})
  await page.locator('#C23 .lab-example').click()
  const stage = page.locator('#C23 .lab-stage[data-example]')
  const panel = stage.locator('dialog')
  await stage.locator('[aria-haspopup=dialog]').click()
  await panel.waitFor()
  const settle = () => panel.evaluate(async el => {
    await new Promise(requestAnimationFrame)
    await Promise.allSettled(el.getAnimations({subtree:true}).map(a => a.finished))
  })
  await settle()
  await cancelSheet(page,panel)
  const grip = await panel.locator('[data-handle]').boundingBox()
  const x = grip.x + grip.width/2, y = grip.y + grip.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x,y-254,{steps:5})
  await page.mouse.move(x,y-122,{steps:3})
  await page.mouse.move(x,y-364,{steps:5})
  await page.mouse.up()
  await settle()
  const toggle = panel.locator('[data-expand]')
  assert.equal(await toggle.getAttribute('aria-expanded'),'true')
  await toggle.click()
  await settle()
  assert(Math.abs((await panel.boundingBox()).y-428)<2)
  await page.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
}

const gestures = { C35:reorder, C17:details, C23:pull, C31:collection }
export const cases = Object.keys(gestures)
export function check(page,id) {
  assert(Object.hasOwn(gestures,id))
  return checkTiers(page,['L1'],async () => {
    await gestures[id](page)
    await page.evaluate(()=>new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(()=>done()))))
    console.log('Gesture complete',id)
  })
}
