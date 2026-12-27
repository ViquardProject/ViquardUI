import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

// Change only the material while a transition is in flight. Freeze the
// compositor clock so we can distinguish a real jump from elapsed time.
async function reversePanel(page) {
  const card = page.locator('#C20')
  await card.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}))
  const frames = await card.evaluate(async node=>{
    const trigger = node.querySelector('[aria-expanded]')
    const panel = node.querySelector('section')
    const sample = () => {
      const {x,y,width,height} = panel.getBoundingClientRect()
      return [x,y,width,height,Number(getComputedStyle(panel).opacity)]
    }
    const freeze = fraction => {
      const moving = panel.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.transform))
      if (!moving) throw new Error('Missing transition at '+document.documentElement.dataset.tier)
      moving.pause()
      moving.currentTime = moving.effect.getTiming().duration * fraction
      return moving
    }
    trigger.click()
    const open = freeze(.23)
    const before = sample()
    document.querySelector('[data-grade=L0]').click()
    await Promise.resolve()
    const after = sample()
    if (open.playState==='idle' || open.playState==='finished') throw new Error('Tier switch ended the entrance')
    panel.querySelector('[data-close]').click()
    const exit = freeze(0)
    const turn = sample()
    exit.currentTime = exit.effect.getTiming().duration * .41
    const leaving = sample()
    trigger.click()
    const again = freeze(0)
    const returned = sample()
    again.finish()
    return {before,after,turn,leaving,returned}
  })
  function continuous(a,b) {
    a.forEach((n,i)=>assert(Math.abs(n-b[i])<(i===4 ? .01 : .5),JSON.stringify({a,b})))
  }
  continuous(frames.before,frames.after)
  continuous(frames.after,frames.turn)
  continuous(frames.leaving,frames.returned)
  assert(frames.before[4]>0 && frames.before[4]<1)
  assert.equal(await card.locator('[aria-expanded]').getAttribute('aria-expanded'),'true')
  await page.keyboard.press('Escape')
  await card.locator('section').waitFor({state:'hidden'})
  assert(await card.locator('[aria-expanded]').evaluate(el=>el===document.activeElement))
}

// The slot and the joined pair use a shared rAF clock. Use a fixed time step
// so rapid reversal and tier changes happen before the spring can settle.
async function handoff(page) {
  const epoch = new Date()
  await page.clock.install({time:epoch})
  await page.clock.pauseAt(new Date(+epoch+1000))
  const url = new URL(page.url())
  url.search = '?tier=L0'
  await page.goto(url.href)
  const select = selector => page.locator(selector).evaluate(el=>el.click())
  const tick = ms => page.clock.runFor(ms)
  await tick(128)
  const rail = page.locator('#C09 [role=tablist]')
  const position = () => rail.evaluate(el=>parseFloat(getComputedStyle(el).getPropertyValue('--vq-position')))
  await select('#C09 [role=tab]:last-of-type')
  await tick(48)
  const at = await position()
  assert(at>0 && at<2,'Tab indicator skipped its travel at L0: '+at)
  await select('[data-grade=L1]')
  assert.equal(await position(),at)
  await tick(16)
  const progress = await position()
  await select('[data-grade=L0]')
  assert.equal(await position(),progress)
  await select('#C09 [role=tab]:first-of-type')
  assert(Math.abs(await position()-progress)<.02)
  await tick(1200)
  assert(Math.abs(await position())<.01)
  assert.equal(await rail.getAttribute('data-vq-moving'),null)
  const pair = page.locator('#C37 .vq-union')
  await pair.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await tick(80)
  const x = () => pair.locator('[data-primary]').evaluate(el=>el.getBoundingClientRect().x)
  const start = await x()
  await select('#C37 [data-gap="0"]')
  await tick(64)
  const midway = await x()
  assert.notEqual(await pair.getAttribute('data-union-moving'),null)
  assert(Math.abs(midway-start)>1)
  await select('[data-grade=L1]')
  await select('[data-grade=L0]')
  assert(Math.abs(await x()-midway)<.5)
  await select('#C37 [data-gap="100"]')
  await tick(1200)
  assert(Math.abs(await x()-start)<.5)
  assert.equal(await pair.getAttribute('data-union-moving'),null)
  assert.equal(await page.locator('.lab-card canvas:visible').count(),0)
}

async function holdThroughDowngrade(page) {
  const thumb = page.locator('#C04 .vq-adjust-thumb')
  const tier = grade => page.locator('[data-grade='+grade+']').evaluate(button=>button.click())
  await tier('L1')
  await thumb.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.clock.runFor(96)
  const rest = await thumb.boundingBox()
  await page.mouse.move(rest.x+rest.width/2,rest.y+rest.height/2)
  await page.mouse.down()
  await page.clock.runFor(720)
  const before = await thumb.boundingBox()
  assert(before.width>rest.width+8)
  await tier('L0')
  await page.clock.runFor(32)
  const after = await thumb.boundingBox()
  assert(Math.abs(after.width-before.width)<.2 && Math.abs(after.height-before.height)<.2)
  assert.equal(await thumb.locator('canvas').count(),0)
  await page.mouse.up()
  await page.clock.runFor(1120)
  assert(Math.abs((await thumb.boundingBox()).width-rest.width)<.2)
  await page.mouse.down()
  await page.clock.runFor(208)
  const base = await thumb.boundingBox()
  assert(base.width>rest.width && base.width<before.width-5)
  for (const time of [0,64,128,320]) {
    if (time) await page.clock.runFor(time)
    assert.equal(await thumb.evaluate(el=>el.style.getPropertyValue('--vq-lens-glow')),'1')
  }
  await page.mouse.up()
  await page.clock.runFor(1120)
  assert(Math.abs((await thumb.boundingBox()).width-rest.width)<.2)
}

// One taller row can move an unrelated pointer target below it, even
// when the active control holds its own transform through a tier change.
async function layout(page) {
  const cards = page.locator('.lab-card:visible')
  const boxes = () => cards.evaluateAll(items=>items.map(item=>{
    const {x,y,width,height} = item.getBoundingClientRect()
    return [item.id,x+scrollX,y+scrollY,width,height]
  }))
  for (const width of [390,1360]) {
    await page.setViewportSize({width,height:930})
    await selectTier(page,'L1','measure card positions')
    const reference = await boxes()
    assert.equal(reference.length,37)
    for (const tier of ['L0','L2','L1']) {
      await selectTier(page,tier,'measure card positions')
      assert.deepEqual(await boxes(),reference,'Card shifted at '+tier+' / '+width)
    }
  }
}

export async function check(page) {
  await layout(page)
  await selectTier(page,'L1','C20 reverse and change material')
  await reversePanel(page)
  await handoff(page)
  await holdThroughDowngrade(page)
}
