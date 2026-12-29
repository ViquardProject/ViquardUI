import assert from 'node:assert/strict'
import { checkTiers } from './tier-history.mjs'

const waitMotion = el => el.evaluate(async node => {
  await new Promise(requestAnimationFrame)
  await Promise.allSettled(node.getAnimations({ subtree: true }).map(a => a.finished))
})
const center = el => el.evaluate(n => n.scrollIntoView({ behavior:'instant', block:'center' }))

async function adaptiveBar(page) {
  const rail = page.locator('#C10 nav')
  const list = page.locator('#C10 .vq-nav-scroll')
  await center(rail)
  await rail.locator('[data-key=heart]').click()
  await list.focus()
  await list.evaluate(el => { el.scrollTop = 121 })
  await page.waitForSelector('#C10 .vq-nav-browse[data-compact]')
  assert.equal(await rail.locator('a:visible').count(), 4)
  assert((await rail.boundingBox()).y <= (await list.boundingBox()).y + 1)
  await page.setViewportSize({ width: 402, height: 874 })
  await page.waitForSelector('#C10 nav[data-compact]')
  await waitMotion(rail)
  // Gecko 换算视口坐标时可能带入小数误差。布局尺寸必须精确，投影误差小于一个布局单位。
  assert.deepEqual(await rail.evaluate(el => {
    const css = getComputedStyle(el)
    return [css.width, css.height, el.offsetWidth, el.offsetHeight]
  }), ['48px','48px',48,48])
  const box = await rail.boundingBox()
  for (const side of [box.width,box.height]) assert(Math.abs(side - 48) < 1/1024, '紧凑导航尺寸 ' + side)
  assert.equal(await rail.locator('a:visible').count(),1)
  assert.equal(await rail.locator('a:visible').getAttribute('data-key'),'heart')
  const offset = await list.evaluate(el => el.scrollTop)
  assert.equal(offset,121,'Moving the controls above the list must not change its scroll position')
  await rail.locator('a:visible').click()
  await page.waitForSelector('#C10 nav:not([data-compact])')
  await waitMotion(rail)
  assert.equal(await list.evaluate(el=>el.scrollTop),offset)
  assert.equal(await rail.locator('a:visible').count(),4)
  await page.setViewportSize({ width: 1024, height: 720 })
  // The old narrow dock was already liquid. A selector alone can resolve
  // before resize and media-query events are delivered to the player.
  await waitMotion(rail)
  await page.waitForSelector('#C10 nav[data-vq-liquid]')
  assert.equal(await rail.locator('[aria-current]').getAttribute('data-key'),'heart')
}

async function player(page) {
  const card = page.locator('#C16')
  const player = card.locator('.vq-nav-player')
  const list = card.locator('.vq-nav-scroll')
  const seek = card.locator('[data-seek]')
  await center(player)
  assert(await card.locator('nav').isHidden())
  assert.equal(await seek.getAttribute('aria-expanded'),'true')
  const audio = card.locator('audio')
  const next = player.locator('[data-next]')
  const name = seek.locator('strong')
  const cover = await seek.locator('img').getAttribute('src')
  assert.equal(await name.innerText(),'白昼')
  await next.click()
  assert.equal(await name.innerText(),'漂浮')
  assert.notEqual(await seek.locator('img').getAttribute('src'),cover)
  assert(await audio.evaluate(el => { el.muted = true; return el.paused && !el.getAttribute('src') }))
  await list.locator('[data-track="0"]').click()
  await player.locator('[data-play][aria-label=暂停]').waitFor()
  await next.click()
  assert.equal(await list.locator('[aria-current]').innerText(),'漂浮')
  await player.locator('[data-play][aria-label=暂停]').click()
  await player.locator('[data-play][aria-label=播放]').waitFor()
  await page.setViewportSize({ width: 390, height: 844 })
  await card.locator('nav').waitFor()
  await card.locator('nav button').nth(1).click()
  assert(await card.locator('nav').evaluate(nav => {
    const current = nav.querySelector('button[aria-current]')
    const other = nav.querySelector('button:not([aria-current])')
    return nav.hasAttribute('data-vq-liquid') && getComputedStyle(current).color === getComputedStyle(other).color
  }), 'Only the moving lens can tint the selected track tab')
  await list.evaluate(el=>{el.scrollTop=86})
  await card.locator('[data-compact]').waitFor()
  await waitMotion(player)
  assert.equal(await player.locator('nav button:visible').count(),1)
  await player.locator('nav button:visible').click()
  await player.locator('nav:not([data-collapsed])').waitFor()
  assert.equal(await list.evaluate(el=>el.scrollTop),86)
  await seek.click()
  const slider = card.locator('input[type=range]')
  await slider.press('End')
  assert.equal(await card.locator('output').innerText(),'0:08 / 0:08')
  await slider.press('Escape')
  assert(await slider.isHidden())
  assert(await seek.evaluate(n=>document.activeElement===n))
  await page.setViewportSize({width:320,height:720})
  const font = await page.evaluate(() => {
    const root = document.documentElement
    const old = root.style.fontSize
    root.style.fontSize = '24px'
    return old
  })
  await list.focus()
  await list.evaluate(el => { el.scrollTop = 148 })
  await card.locator('[data-compact]').waitFor()
  await waitMotion(player)
  const fits = await player.evaluate(el => [...el.querySelectorAll('.vq-playing, [data-seek]')].every(n =>
    n.scrollWidth <= n.clientWidth + 1))
  assert(fits, 'The compact transport should fit a narrow screen with larger text')
  await page.evaluate(old => { document.documentElement.style.fontSize = old },font)
  await page.setViewportSize({width:390,height:844})
}

async function checks(page) {
  const tint = page.locator('#lab-tint')
  const grade = page.locator('[data-grade=L0]')
  await grade.evaluate(el => el.click())
  assert(await tint.isDisabled())
  await page.locator('[data-grade=L1]').evaluate(el=>el.click())
  assert(await tint.isEnabled())
  await page.locator('#lab-options').click()
  await tint.press('End')
  await page.waitForFunction(()=>document.documentElement.style.getPropertyValue('--vq-glass-tint')==='1')
  await page.locator('#lab-system').click()
  assert.equal(await tint.inputValue(),'50')
  await page.keyboard.press('Escape')
  const card = page.locator('#C17')
  await center(card)
  await card.locator('nav a').first().click()
  await card.locator('article a').evaluate(el=>el.click())
  await waitMotion(card)
  assert(await card.locator('article').isHidden())
  assert(await card.locator('nav a').first().evaluate(el=>el===document.activeElement))
}

export async function check(page) {
  await checkTiers(page, ['L1', 'L0', 'L1'], async () => {
    await adaptiveBar(page)
    await player(page)
    await checks(page)
  })
}
