import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

// A scripted selection can change while its row is outside the viewport.
// Only a visible pair of rows may carry a plate across the screen.
export async function check(page) {
  await selectTier(page, 'L1', 'C13 clipped anchors')
  const dock = page.locator('#C13 [data-dock]')
  await dock.waitFor()
  const result = await dock.evaluate(el => {
    const [first, second, last] = el.querySelectorAll('nav button')
    const mark = () => el.querySelector('.vq-nav-mark')
    window.scrollTo({top:0,behavior:'instant'})
    const offscreen = second.getBoundingClientRect().top >= innerHeight
    second.click()
    const updated = second.getAttribute('aria-current') === 'page' && !mark()

    el.scrollIntoView({block:'center',behavior:'instant'})
    const bounds = el.getBoundingClientRect()
    const cut = first.getBoundingClientRect().bottom - bounds.top
    el.style.cssText = 'overflow:auto;height:' + cut + 'px;min-height:0'
    el.scrollTop = 0
    const clipped = last.getBoundingClientRect().top >= el.getBoundingClientRect().bottom
    last.click()
    const hidden = last.getAttribute('aria-current') === 'page' && !mark()
    first.click()
    const frames = mark()?.getAnimations().find(a => a.id === 'vq-mark')?.effect.getKeyframes()
    const fade = frames?.length === 2 && frames[0].opacity < 1 && +frames[1].opacity === 1 &&
      frames.every(f => !f.translate && !f.transform)
    el.removeAttribute('style')
    return {offscreen,updated,clipped,hidden,fade}
  })
  assert.deepEqual(result,{offscreen:true,updated:true,clipped:true,hidden:true,fade:true})
  await dock.locator('.vq-nav-mark').waitFor({state:'detached'})
  assert.equal(await dock.locator('[data-vq-mark]').count(),0)
}
