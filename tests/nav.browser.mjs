import { lens, regrab, tabGestures } from './nav-lens.mjs'
import { interruptedTrips } from './nav-interruptions.mjs'
import { centerBeforePress } from './motion-setup.mjs'
import assert from 'node:assert/strict'

const focused = item => item.evaluate(node => node === document.activeElement)

async function navigationSpring(page) {
  await page.locator('[data-grade=L1]').evaluate(node => node.click())
  const rail = page.locator('#C09 .vq-nav-rail[data-vq-liquid]')
  await rail.scrollIntoViewIfNeeded()
  const trace = await rail.evaluate(async node => {
    const tabs = node.querySelectorAll('[role="tab"]')
    const glass = node.querySelector('.vq-nav-glass')
    const value = name => Number(node.style.getPropertyValue('--vq-' + name))
    const sample = () => {
      const face = new DOMMatrix(getComputedStyle(glass, '::before').transform)
      return { x: value('position'), stretch: value('stretch'), lift: value('lifted'), width: face.a,
        index: [...tabs].findIndex(tab => tab.getAttribute('aria-selected') === 'true') }
    }
    async function move(index, interrupt = false) {
      tabs[index].click()
      const frames = [sample()]
      const deadline = performance.now() + 1600
      while (performance.now() < deadline) {
        await new Promise(requestAnimationFrame)
        const next = sample()
        frames.push(next)
        if (interrupt && next.x > 1.25) break
        if (next.x === index && next.stretch === 0 && next.lift === 0) break
      }
      return frames
    }
    const tap = await move(1)
    const interrupted = await move(2, true)
    const back = await move(0)
    return { tap, interrupted, back }
  })
  const { tap, interrupted, back } = trace
  assert(tap.every(p => p.index === 1) && interrupted.every(p => p.index === 2) && back.every(p => p.index === 0))
  assert(tap.some(p => p.x > 1.01) && tap.some(p => p.width > 1.1), '选区应先伸展再越过吸附点 ' + JSON.stringify(tap))
  assert.deepEqual(tap.at(-1), { x: 1, width: 1, stretch: 0, lift: 0, index: 1 })
  assert.equal(back[0].x, interrupted.at(-1).x, '反向瞬间不应跳到前一个目标')
  assert.equal(back[0].stretch, interrupted.at(-1).stretch)
  assert(back.every(p => p.x >= -.04 && p.x <= 2.04), '外侧回弹不应超出槽宽的 4%')
  assert.deepEqual(back.at(-1), { x: 0, width: 1, stretch: 0, lift: 0, index: 0 })
}

async function scrollEdges(page) {
  const viewport = page.viewportSize()
  for (const id of ['#C10', '#C11', '#C16']) {
    const card = page.locator(id)
    const scroll = card.locator('[data-vq-reflect]')
    const mirror = card.locator('.vq-nav-reflection')
    if (id === '#C16') {
      // A wide player retains its seek control. Only the phone accessory folds.
      await scroll.evaluate(el => { el.scrollTop = 56 })
      await page.waitForFunction(() =>
        document.querySelector('#C16 .vq-nav-reflection span').style.getPropertyValue('--vq-scroll-y') === '-56px')
      assert(await card.locator('input[type=range]').isVisible())
      assert.equal(await card.locator('[data-compact]').count(),0)
      await scroll.evaluate(el => { el.scrollTop = 0 })
      await page.setViewportSize({ width:390, height:844 })
      await card.locator('.vq-track-tabs').waitFor()
    }
    assert.equal(await mirror.getAttribute('aria-hidden'), 'true')
    await scroll.focus()
    const position = await scroll.evaluate(el => {
      el.scrollTop = 56
      return Math.min(el.scrollTop, el.scrollHeight - el.clientHeight)
    })
    await card.locator('[data-compact]').waitFor()
    assert.equal(await mirror.locator('span').evaluate(el => el.style.getPropertyValue('--vq-scroll-y')), -position + 'px')
    await scroll.evaluate(el => { el.scrollTop = 0 })
    await card.locator('[data-compact]').waitFor({ state: 'detached' })
  }
  await page.setViewportSize(viewport)
}

async function assistiveNavigation(page) {
  const rail = page.locator('#C09 .vq-nav-rail')
  for (const [setting, value] of [['tier', 'L0'], ['motion', 'reduce'], ['solid', 'true'], ['contrast', 'true']]) {
    const original = await page.evaluate(([key, next]) => {
      const root = document.documentElement
      const old = root.getAttribute('data-' + key)
      root.setAttribute('data-' + key, next)
      return old
    }, [setting, value])
    assert(await rail.locator('.vq-nav-glass').isHidden(), setting)
    assert.equal(await rail.locator('[role="tab"]').count(), 3)
    assert.equal(await rail.locator('[data-vq-sample]').first().evaluate(el => getComputedStyle(el).maskImage), 'none')
    assert(await page.locator('#C10 .vq-nav-reflection').isHidden())
    await page.evaluate(([key, old]) => {
      if (old === null) document.documentElement.removeAttribute('data-' + key)
      else document.documentElement.setAttribute('data-' + key, old)
    }, [setting, original])
  }
}

async function navigation(page) {
  const tabs = page.locator('#C09 [role="tab"]')
  await tabs.first().focus()
  await page.keyboard.press('End')
  assert(await focused(tabs.last()))
  assert.equal(await tabs.first().getAttribute('aria-selected'), 'true')
  await page.keyboard.press('Space')
  assert.match(await page.locator('#C09 [role="tabpanel"]:visible').innerText(), /轻触/)
  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  assert(await focused(tabs.first()))

  const nav = page.locator('#C10 nav')
  await nav.locator('[data-key="heart"]').click()
  assert.equal(await nav.locator('[aria-current]').getAttribute('data-key'), 'heart')
  assert.equal(new URL(page.url()).hash, '#C10-heart')
  const list = page.locator('#C10 .vq-nav-scroll')
  const count = await page.evaluate(() => history.length)
  await list.evaluate(el => { el.scrollTop = 90 })
  const first = await list.locator('strong').elementHandle()
  await nav.locator('[aria-current]').click()
  assert.deepEqual(await list.evaluate((el, row) => [el.scrollTop, el.firstElementChild === row], first), [90, true])
  assert.equal(await page.evaluate(() => history.length), count)
  await first.dispose()
  await page.goBack()
  await nav.locator('[aria-current][data-key="home"]').waitFor()
  assert.equal(await list.evaluate(el => el.scrollTop), 0)
  assert.equal(await list.locator('strong').textContent(), '最近浏览')
  await page.locator('#C11 button[aria-label="返回上级"]').click()
  assert.equal(await page.locator('#C11 [aria-current]').innerText(), '组件')
  await page.locator('#C11 [aria-controls=vq-path][aria-haspopup=menu]').click()
  await page.keyboard.press('Home')
  await page.keyboard.press('Enter')
  assert.equal(await page.locator('#C11 [aria-current]').innerText(), '资料库')
  assert(await page.locator('#C11 button[aria-label="返回上级"]').isDisabled())
}

async function editing(page) {
  const work = page.locator('#C12 .vq-nav-work')
  const tools = page.locator('#C12 [role="toolbar"]')
  const title = page.locator('#C12 input')
  await work.evaluate(node => node.style.width = '200px')
  const height = await work.evaluate(node => node.offsetHeight)
  await tools.locator('button').first().click()
  assert(await focused(title))
  assert.deepEqual(await title.evaluate(node => [node.selectionStart,node.selectionEnd]), [0,4])
  assert.deepEqual(await tools.locator('button:visible span:visible').allInnerTexts(), ['取消','完成'])
  assert(await tools.locator('[data-tool=share]').isHidden())
  await title.fill('晨光')
  await title.press('Escape')
  assert.equal(await title.inputValue(), '蓝色时刻')
  await tools.locator('button').first().click()
  await title.fill('微风')
  await tools.getByRole('button', { name: '完成' }).click()
  assert.equal(await title.inputValue(), '微风')
  assert(await title.evaluate(input => input.readOnly))
  assert.equal(await work.evaluate(node => node.offsetHeight), height)
  assert.equal(await tools.locator('button:visible svg:visible').count(), 3)
  await tools.locator('button').first().focus()
  await page.keyboard.press('End')
  assert(await focused(tools.locator('button').last()))
  await page.keyboard.press('Enter')
  await page.locator('#vq-edit [data-value=edit]').click()
  assert(await focused(title))
  await title.fill('   ')
  await title.press('Enter')
  assert.equal(await title.getAttribute('aria-invalid'), 'true')
  await title.fill('未保存')
  await title.press('Tab')
  assert(await focused(tools.locator('button').last()))
  await page.keyboard.press('Escape')
  assert.equal(await title.inputValue(), '微风')
  assert(await title.evaluate(input => input.readOnly))
  assert(await focused(tools.locator('button').first()))
  await work.evaluate(node => node.style.removeProperty('width'))

  const sidebar = page.locator('#C13')
  const trigger = sidebar.locator('button[aria-controls=vq-sidebar][aria-haspopup=dialog]')
  const narrow = await trigger.isVisible()
  if (narrow) await trigger.click()
  await sidebar.locator('nav button').nth(1).click()
  assert.equal(await sidebar.locator('strong').innerText(), '已收藏')
  assert.equal(await sidebar.locator('nav').count(), 1)
  if (narrow) await sidebar.locator('dialog').waitFor({ state: 'hidden' })
  const details = page.locator('#C14 details').first()
  await details.locator('button').last().click()
  assert.equal(await details.locator('button').last().getAttribute('aria-pressed'), 'true')
  await details.locator('summary').click()
  await details.locator('button').last().waitFor({ state: 'hidden' })

  const search = page.locator('#C15')
  const field = search.locator('input')
  const searchTrigger = search.locator('button[aria-controls=vq-searchbar]')
  await centerBeforePress(searchTrigger)
  await searchTrigger.click()
  assert(await focused(field))
  await field.fill('动态')
  assert.equal(await search.locator('output').innerText(), '动态原型')
  await field.dispatchEvent('compositionstart')
  await field.press('Escape')
  assert(await field.isVisible())
  await field.dispatchEvent('compositionend')
  await field.press('Escape')
  assert(await field.isHidden())
  assert.equal(await search.locator('output').textContent(), '')
  await searchTrigger.click()
  assert(await focused(field))
  assert.equal(await field.inputValue(), '动态')
  await search.locator('button[data-clear]').click()
  assert.equal(await field.inputValue(), '')
  await search.locator('[data-cancel]').click()
}

async function reading(page) {
  const player = page.locator('#C16')
  await player.locator('input').press('End')
  assert.equal(await player.locator('input').inputValue(), '8')
  await player.locator('input').press('Home')
  await player.locator('[data-play]').click()
  await player.locator('[aria-label="暂停"]').click()
  await player.locator('[aria-label="播放"]').waitFor()

  const list = page.locator('#C17 nav')
  await list.locator('a').last().scrollIntoViewIfNeeded()
  const offset = await list.evaluate(el => el.scrollTop)
  assert(offset > 0)
  await list.locator('a').last().click()
  assert.equal(await page.locator('#C17 h4').innerText(), '雪山')
  await page.locator('#C17 article a').click()
  assert.equal(await list.evaluate(el => el.scrollTop), offset)
  assert.equal(await page.locator('#C17 h4').innerText(), '旅行笔记')
  assert(await focused(list.locator('a').last()))
  const scroll = page.locator('#C18 [role="region"]')
  await scroll.evaluate(el => { el.scrollTop = el.scrollHeight })
  assert(await scroll.evaluate(el => {
    const bounds = el.getBoundingClientRect()
    const edge = el.querySelector('th').getBoundingClientRect().top
    const tail = el.querySelector('tr:last-child td').getBoundingClientRect().bottom
    return Math.abs(edge - bounds.top) < 2 && Math.abs(tail - bounds.bottom) < 2
  }))
}

async function layers(page) {
  const files = page.locator('#C19')
  const trigger = files.locator('[aria-controls=vq-file][aria-haspopup=menu]')
  await trigger.click()
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('ArrowRight')
  assert(await files.getByRole('menuitem', { name: '旅行' }).isVisible())
  await page.keyboard.press('Escape')
  assert(await files.getByRole('menuitem', { name: '标星' }).isVisible())
  await page.keyboard.press('Escape')
  assert(await focused(trigger))
  await trigger.click()
  await files.getByRole('menuitem', { name: '移动到' }).click()
  await files.getByRole('menuitem', { name: '旅行' }).click()
  assert.match(await files.locator('output').innerText(), /旅行/)
  assert(await trigger.evaluate(node => {
    const bounds = node.getBoundingClientRect()
    return bounds.top >= 0 && bounds.bottom <= innerHeight
  }), '菜单命令不得触发外层分类切换或页面跳转')
  const info = page.locator('#C20')
  await info.locator('[aria-expanded]').click()
  await info.locator('[aria-pressed]').click()
  assert.equal(await info.locator('[aria-pressed]').getAttribute('aria-pressed'), 'true')
  const buttons = await info.locator('section button').evaluateAll(nodes => nodes.map(n => n.getBoundingClientRect().top))
  assert(Math.abs(buttons[0] - buttons[1]) < 1)
  await page.keyboard.press('Escape')
  await info.locator('section').waitFor({ state: 'hidden' })

  const tip = page.locator('#C21 [role="tooltip"]')
  await page.locator('#C21 .vq-nav button').scrollIntoViewIfNeeded()
  await page.locator('#C21 .vq-nav button').focus()
  await tip.waitFor()
  await page.keyboard.press('Escape')
  await tip.waitFor({ state: 'hidden' })
  const confirm = page.locator('#C22')
  await confirm.locator('.vq-glass-source[aria-haspopup=dialog]').click()
  assert(await focused(confirm.locator('[data-safe]')))
  await page.keyboard.press('Escape')
  await confirm.locator('dialog').waitFor({ state: 'hidden' })
  await confirm.locator('.vq-glass-source[aria-haspopup=dialog]').click()
  await confirm.locator('[value="remove"]').click()
  await confirm.getByRole('button', { name: '撤销' }).click()
  assert(await focused(confirm.locator('.vq-glass-source[aria-haspopup=dialog]')))
}

async function picker(page) {
  const card = page.locator('#C23')
  const trigger = card.locator('[aria-controls=vq-city-picker][aria-haspopup=dialog]')
  const panel = card.locator('dialog')
  for (const width of [1360, 360]) {
    await page.setViewportSize({ width, height: 790 })
    await trigger.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
    await trigger.click()
    await panel.locator('[aria-pressed=true]').waitFor()
    assert(await panel.locator('[data-expand]').isHidden())
    assert(await panel.locator('[data-handle]').isHidden())
    assert(await focused(panel.locator('[aria-pressed=true]')))
    await panel.evaluate(node => Promise.all(node.getAnimations().map(anim => anim.finished)))
    await expectDesktopOptions(panel)
    const box = await panel.boundingBox()
    const button = await trigger.boundingBox()
    assert(await panel.evaluate(node => node.offsetWidth === 130 && node.offsetHeight <= 298))
    // Firefox can return 298.0000305 for a 298px panel after the opening transform.
    assert(Math.abs(box.width - 130) < .001 && box.height < 298.001 && box.x >= 7 && box.x + box.width <= width - 7, JSON.stringify(box))
    assert(await panel.evaluate(node => node.hasAttribute('data-small')), '桌面选择器在 DPR 1 下应满足轻量模糊预算')
    const distance = Math.max(button.y - box.y - box.height, box.y - button.y - button.height)
    assert(Math.abs(distance - 4) <= 1, '单选菜单靠近触发器')
    if (width === 1360) await page.mouse.click(4,4)
    else await page.keyboard.press('Escape')
    await panel.waitFor({ state: 'hidden' })
    assert(await focused(trigger))
  }
  await trigger.click()
  await page.keyboard.press('Home')
  for (let i = 0; i < 3; i++) await page.keyboard.press('ArrowDown')
  assert(await focused(card.getByRole('button', { name: '南京' })))
  await page.keyboard.press('Enter')
  assert.match(await card.locator('output').innerText(), /南京/)
  await panel.waitFor({ state: 'hidden' })
}

async function expectDesktopOptions(panel) {
  assert.equal(await panel.getAttribute('aria-labelledby'),'vq-city-title')
  assert(await panel.locator('form').isHidden())
  assert(await panel.locator('[data-safe]').isHidden())
  assert.equal(await panel.locator('[aria-pressed]:visible').count(),12)
  const metrics = await panel.locator('[aria-pressed=true]').evaluate(el=>{
    const mark = getComputedStyle(el,'::after')
    return [el.offsetHeight,mark.content,parseFloat(mark.insetInlineStart),parseFloat(getComputedStyle(el).paddingInlineStart)]
  })
  assert.equal(metrics[0],24)
  assert.match(metrics[1],/✓/)
  assert(metrics[2] < metrics[3])
}

export async function check(page) {
  await navigationSpring(page)
  await lens(page, '#C09', '[role="tab"]')
  await lens(page, '#C10', 'a')
  await tabGestures(page)
  await scrollEdges(page)
  await assistiveNavigation(page)
  await navigation(page)
  await editing(page)
  await reading(page)
  await layers(page)
  await picker(page)
  await regrab(page)
  await interruptedTrips(page)
}
