import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

// Exercise edited cards at the exact animation start. Sampling in the
// same task as the clicks keeps the assertions independent of frame rate.
export async function check(page) {
  await selectTier(page, 'L1', 'edited navigation')
  const result = await page.evaluate(() => {
    function edit(id, patch) {
      document.querySelector('.lab-directory a[href="#' + id + '"]').click()
      const code = document.querySelector('#lab-code')
      code.value = JSON.stringify({ ...JSON.parse(code.value), ...patch })
      code.dispatchEvent(new Event('input', { bubbles: true }))
      const error = document.querySelector('#lab-error').textContent
      if (error) throw Error(id + ' ' + error)
      const stage = document.querySelector('#lab-example #' + id + ' .lab-stage')
      stage.scrollIntoView({ block: 'center', behavior: 'instant' })
      return selector => stage.querySelector(selector)
    }
    const moving = (node, name) => node?.getAnimations().some(a => a.id === name)
    const folder = edit('C14', { expandAll: true })
    folder('details button:nth-child(2)').click()
    const mark = moving(folder('.vq-nav-mark'), 'vq-mark')

    const player = edit('C16', { index: 3, position: 4 })
    const track = player('[data-track="3"]')
    const time = player('[data-elapsed]').textContent
    player('.vq-track-tabs button:nth-child(2)').click()
    const reorder = player('[data-track]') === track && moving(track, 'vq-move')

    const stack = edit('C17', { title: '旅途', firstTitle: '秋日', firstText: '再到松林。' })
    stack('nav a').click()
    const title = stack('h4')
    const detail = [title.textContent, stack('article p').textContent, moving(title, 'vq-title')]
    stack('.vq-nav-route article a').click()
    const back = title.textContent

    const hint = edit('C21', { label: '保存', tip: '保存照片', activeLabel: '已保存', activeTip: '移除照片' })
    const button = hint('button')
    const tip = hint('[role=tooltip] span')
    button.click()
    const active = [button.textContent, tip?.textContent]
    button.click()
    return { mark, time, reorder, detail, back, active, idle: [button.textContent, tip?.textContent] }
  })
  assert.deepEqual(result, {
    mark: true, time: '0:04', reorder: true, detail: ['秋日', '再到松林。', true], back: '旅途',
    active: ['已保存', '移除照片'], idle: ['保存', '保存照片'],
  })

  // A direct click can focus the button before pointerup. The hint grows
  // from that same spot and must not intercept the release.
  const button = page.locator('#C21 [aria-describedby=vq-tip]')
  await button.click()
  assert.equal(await button.getAttribute('aria-pressed'), 'true')
  await button.focus()
  const tip = page.locator('#vq-tip')
  await tip.waitFor()
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#vq-tip')).pointerEvents !== 'none')
  await page.keyboard.press('Escape')
  await tip.waitFor({ state: 'hidden' })
}
