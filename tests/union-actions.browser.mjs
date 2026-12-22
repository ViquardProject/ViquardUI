import assert from 'node:assert/strict'

const focused = locator => locator.evaluate(node => document.activeElement === node)

function sample(page) {
  const card = page.locator('#C37')
  const trigger = card.locator('.vq-union [aria-haspopup=menu]')
  const panel = card.locator('.vq-union-menu')
  const item = key => panel.locator('[role=menuitem][data-value=' + key + ']')
  const choose = async key => {
    await trigger.click()
    await item(key).click()
    await panel.waitFor({ state: 'hidden' })
    assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
  }
  return {
    card, trigger, panel, item, choose,
    title: card.locator('[data-thread-title]'),
    body: card.locator('[data-thread-body]'),
    form: card.locator('[data-pair-edit]'),
    undo: card.locator('[data-pair-undo]'),
    status: card.locator('[data-thread-status]'),
  }
}

async function keys(page, { trigger, panel, item }) {
  await trigger.press('Enter')
  await panel.getByRole('menu').waitFor()
  assert.equal(await trigger.getAttribute('aria-expanded'), 'true')
  assert(await trigger.evaluate(el => {
    const target = document.getElementById(el.getAttribute('aria-controls'))
    return Boolean(target?.closest('.vq-union-menu'))
  }))
  const rows = panel.getByRole('menuitem')
  assert.deepEqual(await rows.evaluateAll(items => items.map(el => el.dataset.value)),
    ['new','pin','rename','copy','archive','agents','changes','files'])
  assert(await rows.evaluateAll(items => items.every(el => el.querySelector('svg use')?.getBBox().width > 0)))
  assert(await focused(item('new')))
  for (const [key, target] of [['End','files'], ['ArrowUp','changes'], ['Home','new'], ['ArrowDown','pin']]) {
    await page.keyboard.press(key)
    assert(await focused(item(target)), key + ' should move focus to ' + target)
  }
  await page.keyboard.press('Escape')
  await panel.waitFor({ state: 'hidden' })
  assert(await focused(trigger))
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
}

async function rename({ card, title, choose, trigger, form, body }) {
  const input = form.locator('input')
  const name = '标题 <b> A & B'
  await choose('rename')
  assert(await focused(input))
  assert(await body.isHidden())
  await input.fill('  ')
  await input.press('Enter')
  assert.equal(await input.getAttribute('aria-invalid'), 'true')
  await input.fill('  ' + name + '  ')
  await input.press('Enter')
  assert(await form.isHidden() && await body.isVisible() && await focused(trigger))
  for (const el of [title, card.locator('[data-thread-context]')]) {
    assert.equal(await el.textContent(), name)
    assert.equal(await el.locator('b').count(), 0)
    assert.equal(await el.getAttribute('data-private'), '')
  }
  await choose('rename')
  assert.equal(await input.inputValue(), name)
  await input.fill('取消这次修改')
  await input.dispatchEvent('keydown', { key: 'Escape', isComposing: true })
  assert(await form.isVisible(), 'Do not dismiss an editor during composition')
  await input.press('Escape')
  assert(await focused(trigger) && await form.isHidden())
  assert.equal(await title.textContent(), name)
}

async function commands({ card, trigger, item, choose, body, title, undo }) {
  await choose('pin')
  assert.equal(await item('pin').locator('span').textContent(), 'Unpin')
  assert.match(await card.locator('[data-thread-subtitle]').textContent(), /已置顶/)
  const name = await title.textContent()
  await choose('archive')
  assert.equal(await item('archive').locator('span').textContent(), 'Unarchive')
  await undo.press('Space')
  assert(await focused(trigger))
  assert.equal(await item('archive').locator('span').textContent(), 'Archive')
  assert.equal(await title.textContent(), name)
  await choose('pin')
  assert.equal(await item('pin').locator('span').textContent(), 'Pin')
  for (const [key, text] of [['agents','玻璃材质'],['files','TypeScript'],['changes','+6']]) {
    await choose(key)
    assert.equal(await body.getAttribute('data-view'), key)
    assert((await body.innerText()).includes(text))
    assert.equal(await body.locator('li').count(), 3)
  }
}

async function copyAndReset(page, { card, title, body, choose, undo, status, trigger, panel }, original) {
  // Only the test double receives the fixture ID. Never request permission
  // to inspect or change the system clipboard.
  assert(await page.evaluate(() => {
    const fake = {
      writes: [], mode: 'ok',
      writeText(text) {
        this.writes.push(text)
        if (this.mode === 'blocked') return Promise.reject(new Error('Blocked'))
        if (this.mode === 'wait') return new Promise(resolve => { this.release = resolve })
        return Promise.resolve()
      }
    }
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: fake })
    return navigator.clipboard === fake
  }))
  const previous = await title.textContent()
  await choose('copy')
  assert.match(await status.textContent(), /已复制/)
  await choose('new')
  assert.equal(await title.textContent(), '新对话')
  assert.equal(await body.locator('[data-added]').count(), 0)
  await page.evaluate(() => { navigator.clipboard.mode = 'blocked' })
  await choose('copy')
  assert.deepEqual(await page.evaluate(() => navigator.clipboard.writes), ['vq-thread-1','vq-thread-2'])
  assert.match(await status.textContent(), /请手动复制 vq-thread-2/)
  await undo.click()
  assert.equal(await title.textContent(), previous)
  await page.evaluate(() => { navigator.clipboard.mode = 'wait' })
  await choose('copy')
  await choose('pin')
  await page.evaluate(() => navigator.clipboard.release())
  assert.match(await status.textContent(), /已置顶/, 'Older completion must not replace the latest feedback')
  await choose('copy')
  await trigger.press('Enter')
  await panel.waitFor()
  await card.locator('.lab-reset').evaluate(button => button.click())
  await page.evaluate(() => navigator.clipboard.release())
  assert.equal(await panel.count(), 1)
  assert(await panel.isHidden() && await undo.isHidden())
  assert.equal(await title.textContent(), original)
  assert.equal(await title.getAttribute('data-private'), null)
  assert.equal(await status.textContent(), '')
  assert.equal(await trigger.getAttribute('aria-expanded'), 'false')
  await trigger.press('Enter')
  await panel.getByRole('menu').waitFor()
  await page.keyboard.press('Escape')
  assert(await focused(trigger))
}

export async function check(page) {
  const demo = sample(page)
  await demo.card.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  const original = await demo.title.textContent()
  await keys(page, demo)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForSelector('html[data-tier=L0]')
  await rename(demo)
  await commands(demo)
  await copyAndReset(page, demo, original)
}
