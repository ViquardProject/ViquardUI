import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

async function edit(page, id, patch) {
  await page.locator('#lab-sidebar .lab-directory a[href="#' + id + '"]').evaluate(link => link.click())
  const stage = page.locator('#lab-example #' + id + ' .lab-stage')
  const field = page.locator('#lab-code')
  await field.fill(JSON.stringify({ ...JSON.parse(await field.inputValue()), ...patch }))
  assert.equal(await page.locator('#lab-error').textContent(), '', id)
  return stage
}

async function selection(page) {
  const stage = await edit(page, 'C31', { titles: ['序', '第二章 · 雨中漫步', '结尾'], showPages: false })
  await selectTier(page, 'L1', 'Gallery selection')
  const sample = await stage.evaluate(root => {
    const marker = root.querySelector('.vq-list-marker')
    const list = root.querySelector('ul')
    const rect = el => el.getBoundingClientRect()
    const middle = el => rect(el).top + rect(el).height / 2
    const inputs = list.querySelectorAll('input')
    inputs[1].click()
    const animations = root.getAnimations({ subtree: true }).filter(a => ['vq-symbol', 'vq-list-marker'].includes(a.id))
    for (const a of animations) {
      a.pause()
      a.currentTime = a.effect.getTiming().duration * .42
    }
    const check = list.querySelector('input:checked ~ svg:last-child')
    const offset = Math.abs(rect(marker).left - rect(list).left)
    const drift = Math.abs(middle(marker) - middle(check))
    const before = middle(marker)
    inputs[2].click()
    return { count: animations.length, offset, drift, jump: Math.abs(middle(marker) - before) }
  })
  assert.equal(sample.count, 2)
  assert(Math.max(sample.offset, sample.drift, sample.jump) < 1, 'List selection moved off its row ' + JSON.stringify(sample))
}

async function pagination(page) {
  const stage = await edit(page, 'C33', { pages: ['目录', '散文', '诗歌', '后记'], numbered: false })
  const dot = stage.locator('.vq-page-dot').last()
  await dot.press('Enter')
  await page.waitForURL(/#C33-4$/)
  assert.equal(await stage.locator('output').textContent(), '后记')
  await page.waitForFunction(() => {
    const center = selector => {
      const rect = document.querySelector('#lab-example #C33 ' + selector).getBoundingClientRect()
      return rect.left + rect.width / 2
    }
    return Math.abs(center('[aria-current]') - center('.vq-page-mark')) < .5
  })
  await page.locator('#lab-restore').click()
  assert.equal(await stage.locator('.vq-page-dot').count(), 3)
  assert.equal(await page.evaluate(() => location.hash), '#C33')
}

export async function check(page) {
  const font = node => getComputedStyle(node).fontSize
  const original = await page.locator('#C67 .vc-wheel output').evaluate(font)
  await selection(page)
  await pagination(page)
  const editor = await edit(page, 'C36', { text: '在水一方', italic: true })
  const field = editor.locator('textarea')
  await field.focus()
  await field.evaluate(node => node.setSelectionRange(1, 3))
  await editor.locator('[data-command=bold]').click()
  assert.deepEqual(await field.evaluate(node => [node.selectionStart, node.selectionEnd]), [1, 3])
  const dial = await edit(page, 'C67', { value: 71 })
  assert.equal(await dial.locator('output').evaluate(font), original)
  const chart = await edit(page, 'C68', { labels: ['周六', '周日'], values: [4290, 6130] })
  await chart.locator('input').press('Home')
  assert.equal(await chart.locator('output').textContent(), '周六 · 4290')
}
