import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

const near = (value,expected) => assert(Math.abs(value - expected) < 1.2, value + ' vs ' + expected)
const ready = async page => {
  await page.waitForSelector('#C37 .vq-union-menu:not([data-landing])')
}
const idle = page => page.waitForSelector('#C37 .vq-union:not([data-union-moving])')
const pointer = el => el.dispatchEvent(new MouseEvent('click',{ bubbles:true, detail:1 }))

async function desktop(page, { pair, start, trigger, panel }) {
  const box = await pair.boundingBox()
  near(box.width,73)
  near(box.height,36)
  assert(await pair.evaluate(el=>el.hasAttribute('data-split')))
  await start.click()
  await idle(page)
  assert.equal(await pair.getAttribute('data-split'),null)
  await start.click()
  await idle(page)
  // The gallery can shift as the surrounding cards finish layout. Leave
  // room for the full 248px menu below the button before testing that side.
  await trigger.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  const a = await start.boundingBox(), b = await trigger.boundingBox()
  assert(b.y + b.height + 248 <= page.viewportSize().height - 8)
  near(b.x - a.x - a.width,8)
  near(b.x + b.width,box.x + box.width)
  await trigger.click()
  await ready(page)
  const rect = await panel.boundingBox()
  assert.equal(await panel.getAttribute('data-side'),'below')
  near(rect.x,b.x - 5)
  near(rect.y,b.y + b.height - 2)
  near(rect.height,248)
  near(rect.width,203)
  assert.equal(await pair.getAttribute('data-menu-origin'),null)
  await page.mouse.click(4,4)
  await panel.waitFor({state:'hidden'})
  await start.click()
  await start.evaluate(node => node.click())
  await idle(page)
  near((await start.boundingBox()).x,a.x)
  await start.click()
  await idle(page)
}

async function phone(page, { card, pair, trigger, panel }) {
  await card.locator('[data-gap="0"]').tap()
  await idle(page)
  await card.evaluate(async el=>{
    await new Promise(requestAnimationFrame)
    el.scrollIntoView({block:'start',behavior:'instant'})
    await new Promise(requestAnimationFrame)
  })
  await trigger.click()
  await ready(page)
  const box = await pair.boundingBox(), rect = await panel.boundingBox()
  near(box.width,91)
  near(box.height,40)
  near(rect.x + rect.width,box.x + box.width)
  near(rect.y,box.y)
  near(rect.width,222)
  assert(rect.height >= 378 && rect.height < 390)
  assert.equal(await pair.evaluate(el=>getComputedStyle(el).opacity),'0')
  assert.equal(await panel.getByRole('menuitem').count(),8)
  assert(await panel.evaluate(el=>el.hasAttribute('data-vq-pane')))
  await page.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
  assert.equal(await pair.evaluate(el=>getComputedStyle(el).opacity),'1')
  const range = card.locator('input[type=range]')
  await range.evaluate(el => {
    el.value = '45'
    el.dispatchEvent(new Event('input',{bubbles:true}))
  })
  await page.waitForSelector('#C37 [data-union-blend]')
  const film = pair.locator('.vq-union-film').first()
  const shape = await film.evaluate(el=>el.style.clipPath)
  assert.match(shape,/^path\(/)
  await trigger.evaluate(pointer)
  await panel.waitFor({state:'visible'})
  await page.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
  assert.equal(await film.evaluate(el=>el.style.clipPath),shape)
  await card.locator('[data-gap="100"]').click()
  await idle(page)
  // Some engines center the preset at the bottom of the card on click.
  // The separated-cap case specifically exercises a downward opening.
  await card.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
  await trigger.click()
  await ready(page)
  assert.equal(await pair.evaluate(el=>getComputedStyle(el).opacity),'1')
  assert.equal(await trigger.evaluate(el=>getComputedStyle(el).opacity),'0')
  assert((await panel.boundingBox()).y >= (await pair.boundingBox()).y + 40)
  await page.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
}

async function interrupt(page, { trigger, pair, panel }) {
  const shape = await trigger.evaluate(el => {
    const menu = el.closest('.lab-pair-head').querySelector('.vq-union-menu')
    const click = () => el.dispatchEvent(new MouseEvent('click',{bubbles:true,detail:1}))
    click()
    const outline = menu.getAnimations().find(a => a.effect.getKeyframes().some(k => k.transform))
    if (!outline) return null
    const duration = outline.effect.getTiming().duration
    const sizes = [.01,.15,.59,1,.84].map(t => {
      outline.currentTime = duration * t
      const r = menu.getBoundingClientRect()
      return [r.width,r.height]
    })
    const commands = menu.querySelector('[role=menu]')
    for (const a of commands.getAnimations()) a.currentTime = duration * .30
    if (getComputedStyle(commands).transform !== 'none' || getComputedStyle(commands).filter !== 'none')
      throw Error('The labels should travel with the glass without a second zoom or blur')
    outline.currentTime = duration * .35
    click()
    click()
    return sizes
  })
  assert(shape)
  near(shape[0][0],40)
  near(shape[1][0],shape[1][1])
  assert(shape[2][0]>shape[3][0])
  assert(shape[4][0]>=shape[3][0]-.01 && shape[4][0]<=shape[2][0], 'Settle after a single crest')
  await ready(page)
  assert.equal(await trigger.getAttribute('aria-expanded'),'true')
  await page.keyboard.press('Escape')
  await page.emulateMedia({ reducedMotion:'reduce' })
  await panel.waitFor({state:'hidden'})
  await page.waitForSelector('html[data-tier=L0]')
  assert.equal(await pair.getAttribute('data-menu-origin'),null)
  assert.equal(await trigger.evaluate(el=>getComputedStyle(el).opacity),'1')
}

async function constrained(page, { card, trigger, panel }) {
  await page.setViewportSize({width:320,height:350})
  await card.evaluate(el => {
    el.dir = 'rtl'
    document.documentElement.style.fontSize = '200%'
    el.scrollIntoView({block:'start',behavior:'instant'})
  })
  await trigger.press('Enter')
  await ready(page)
  const r = await panel.boundingBox()
  assert(r.x >= 7 && r.y >= 7 && r.x+r.width <= 313 && r.y+r.height <= 343)
  assert.equal(await panel.evaluate(el=>el.getAnimations({subtree:true}).length),0)
  await page.keyboard.press('End')
  const end = await panel.getByRole('menuitem').last().boundingBox()
  assert(end.y >= r.y - 1 && end.y + end.height <= r.y + r.height + 1)
  await page.keyboard.press('Escape')
  assert(await panel.isHidden())
}

function controls(page) {
  const card = page.locator('#C37')
  const pair = card.locator('.vq-union')
  return { card,pair,start:pair.locator('[data-primary]'),trigger:pair.locator('[aria-haspopup=menu]'),
    panel:card.locator('.vq-union-menu') }
}

export async function check(page) {
  await selectTier(page,'L1','desktop union')
  const group = controls(page)
  await group.card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await desktop(page,group)
  // Narrowing a mouse window must not turn its toolbar into a touch menu.
  await page.setViewportSize({width:393,height:854})
  await group.trigger.click()
  await ready(page)
  assert(await group.panel.evaluate(el=>el.hasAttribute('data-desktop')))
  assert.equal(await group.pair.getAttribute('data-menu-origin'),null)
  await page.keyboard.press('Escape')
  await group.panel.waitFor({state:'hidden'})
  const engine = page.context().browser()
  if (engine.browserType().name() === 'firefox') return
  const mobile = await engine.newPage({viewport:{width:393,height:854},hasTouch:true,isMobile:true})
  try {
    await mobile.goto(page.url())
    await mobile.waitForSelector('html[data-ready=true]')
    const touch = controls(mobile)
    await selectTier(mobile,'L1','touch union')
    await phone(mobile,touch)
    await selectTier(mobile,'L1','touch reversal')
    await interrupt(mobile,touch)
    await constrained(mobile,touch)
  } finally {
    await mobile.close()
  }
}
