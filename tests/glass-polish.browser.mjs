import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

const photo = async (page, file) => {
  if (process.env.VQ_CAPTURE && page.context().browser().browserType().name() === 'chromium') {
    await page.screenshot({ path: 'artifacts/component-check/' + file + '.png', animations: 'allow' })
  }
}
const focused = item => item.evaluate(el => document.activeElement === el)
const settle = scope => scope.evaluate(async root => {
  const items = root.getAnimations({subtree:true}).filter(a => a.effect.getComputedTiming().endTime < Infinity)
  await Promise.allSettled(items.map(a => a.finished))
})

async function colors(page) {
  await page.locator('#lab-theme').evaluate(el => { if (el.getAttribute('aria-pressed') === 'false') el.click() })
  const pair = () => page.evaluate(() => {
    const property = (selector,name) => getComputedStyle(document.querySelector(selector)).getPropertyValue(name).trim()
    return [property('#C03 [data-adjust=switch]','--vq-switch-on'),property('#C04 [data-adjust=slider]','--vq-accent')]
  })
  const initial = await pair()
  assert.notEqual(initial[0],initial[1])
  const seen = new Set()
  for (const value of ['blue','orange','green','violet','rose']) {
    await page.locator('[name=lab-color][value='+value+']').check()
    const [toggle, slider] = await pair()
    assert(toggle && toggle === slider)
    assert(!seen.has(slider))
    seen.add(slider)
    assert(await page.locator('[name=lab-settings-color][value='+value+']').isChecked())
  }
  await settle(page.locator('.lab-section').first())
  await photo(page,'05-rose')
  await page.locator('#lab-options').click()
  await page.locator('[name=lab-settings-color][value=green]').check()
  await settle(page.locator('#lab-settings'))
  await photo(page,'09-settings')
  assert(await page.locator('[name=lab-color][value=green]').isChecked())
  await page.locator('[name=lab-settings-color][value=system]').check()
  assert.deepEqual(await pair(),initial)
  await page.keyboard.press('Escape')
}

async function reverse(page) {
  const field = page.locator('#C15')
  await field.evaluate(el => el.scrollIntoView({block:'center'}))
  const button = field.locator('[aria-controls=vq-searchbar]')
  const player = page.locator('#C16')
  for (const pair of [[field,'[aria-controls=vq-searchbar]'],[player,'[data-seek]']]) {
    const [region, selector] = pair
    const toggle = region.locator(selector)
    await toggle.evaluate(item => {
      if (item.getAttribute('aria-expanded') === 'true') item.click()
      item.click()
      document.activeElement.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true,cancelable:true}))
    })
    await settle(region)
    assert.equal(await toggle.getAttribute('aria-expanded'),'false')
    assert(await focused(toggle))
  }
  assert(await button.isVisible())
  assert(await field.locator('form').isHidden())
  assert(!await player.locator('.vq-nav-player').evaluate(node => node.hasAttribute('data-seeking')))
}

async function tools(page) {
  const bar = page.locator('#C12 [role=toolbar]')
  const more = bar.locator('button').last()
  const command = page.locator('#vq-edit [data-value=star]')
  await more.click()
  const offset = () => command.evaluate(item => {
    const svg = item.querySelector('svg')
    return svg && [svg.getBoundingClientRect().x - item.getBoundingClientRect().x,svg.getBoundingClientRect().width]
  })
  await settle(page.locator('#vq-edit'))
  const before = await offset()
  assert(before && before[1] > 0)
  await command.click()
  await more.click()
  await settle(page.locator('#vq-edit'))
  assert.equal(await command.innerText(),'移除星标')
  assert.deepEqual(await offset(),before)
  await photo(page,'06-starred')
  await page.keyboard.press('Escape')
  await bar.locator('button').first().click()
  await more.press('ArrowDown')
  assert(await page.locator('#vq-edit').isHidden())
  await more.press('Enter')
  assert(await focused(bar.locator('button').first()))
}

async function resizeMenu(page) {
  if (!await page.evaluate(() => matchMedia('(pointer:fine)').matches)) return
  const menu = page.locator('#vq-file')
  const trigger = page.locator('#C19 .vq-menu-source')
  await trigger.evaluate(el => el.scrollIntoView({block:'center'}))
  await trigger.click()
  const move = menu.locator('[data-branch=move]:not([data-back])')
  assert.equal(await move.getAttribute('aria-haspopup'),'menu')
  assert.equal(await move.getAttribute('aria-expanded'),'false')
  await move.click()
  const archive = menu.locator('[data-branch=archive]')
  await archive.click()
  const leaf = menu.locator('[data-value="归档 / 今年"]')
  const sides = menu.locator('.vq-menu-column')
  assert.equal(await sides.count(),2)
  assert(await focused(leaf))
  await page.mouse.move(5,5)
  await page.setViewportSize({width:1340,height:page.viewportSize().height})
  await settle(menu)
  assert.equal(await sides.count(),2)
  assert(await focused(leaf))
  await photo(page,'07-columns')
  await page.keyboard.press('ArrowDown')
  assert(await focused(menu.locator('[data-value="归档 / 去年"]')))
  await page.keyboard.press('Escape')
  assert(await focused(archive))
  await page.keyboard.press('Escape')
  assert(await focused(move))
  assert.equal(await move.getAttribute('aria-expanded'),'false')
  await page.keyboard.press('Escape')
  assert(await focused(trigger))
}

async function sidebars(page) {
  const rail = page.locator('#lab-rail')
  const panel = page.locator('#lab-sidebar .lab-side-panel')
  await rail.click()
  await settle(panel)
  assert.equal(await rail.getAttribute('aria-expanded'),'false')
  await rail.click()
  await settle(panel)
  assert(await panel.isVisible())
  const compact = page.locator('#C13 [data-fold-rail]')
  const centered = () => compact.evaluate(el => {
    const box = el.getBoundingClientRect()
    const icon = el.querySelector('svg').getBoundingClientRect()
    return Math.hypot(icon.x + icon.width/2 - box.x - box.width/2,icon.y + icon.height/2 - box.y - box.height/2)
  })
  assert(await centered() < .51,'The sidebar glyph should be centered in the button')
  await compact.click()
  const dock = page.locator('#C13 [data-dock]')
  assert(await dock.evaluate(node => node.inert))
  await settle(dock)
  assert(await centered() < .51,'The collapsed sidebar glyph should stay centered')
  await compact.click()
  await settle(dock)
  assert(!await dock.evaluate(node => node.inert))
  await page.setViewportSize({width:390,height:790})
  const card = page.locator('#C13')
  await card.evaluate(el => el.scrollIntoView({block:'center'}))
  await selectTier(page,'L1','compact sidebar parallax')
  const trigger = card.locator('[aria-controls=vq-sidebar][aria-haspopup=dialog]')
  await trigger.click()
  const box = card.locator('dialog')
  await settle(box)
  const state = await box.evaluate(dialog => {
    const list = dialog.querySelector('[data-index]')
    dialog.dispatchEvent(new Event('cancel',{cancelable:true}))
    const sample = f => {
      for(const a of dialog.getAnimations({subtree:true})) {
        a.pause()
        a.currentTime = a.effect.getTiming().duration * f
      }
      return [dialog.getBoundingClientRect().x,list.getBoundingClientRect().x]
    }
    const result = [sample(.13),sample(.58),sample(.88)]
    for(const a of dialog.getAnimations({subtree:true})) a.finish()
    return result
  })
  for (const [i,[edge,rows]] of state.entries()) {
    assert(edge < 0 && Math.abs(rows - edge * .3) < 2, JSON.stringify(state))
    if (i) assert(state[i - 1][0] > edge)
  }
  await box.waitFor({state:'hidden'})
  await page.waitForFunction(() => document.activeElement === document.querySelector('#C13 [aria-controls=vq-sidebar][aria-haspopup=dialog]'))
  await trigger.click()
  await page.keyboard.press('Escape')
  await box.waitFor({state:'hidden'})
  assert.equal(await box.getAttribute('data-returning'),null)
  await page.locator('#lab-open').click()
  await settle(panel)
  await photo(page,'08-compact')
  await page.keyboard.press('Escape')
  await settle(panel)
  assert(await focused(page.locator('#lab-open')))
}

export async function check(page) {
  await colors(page)
  await tools(page)
  await reverse(page)
  await resizeMenu(page)
  await sidebars(page)
}
