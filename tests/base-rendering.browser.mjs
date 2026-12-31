import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

const slots = bar => bar.locator('a').evaluateAll(links => links.map(link => {
  const r = link.getBoundingClientRect()
  return r.left + r.width / 2 - link.parentElement.getBoundingClientRect().left
}))

// Sample clear areas of the actual rail and pill, avoiding icon strokes and text.
async function selection(bar) {
  const png = await bar.screenshot({ animations:'disabled' })
  return bar.evaluate(async (el, bytes) => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + bytes
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img,0,0)
    const rect = el.getBoundingClientRect()
    const levels = Array.from(el.querySelectorAll('a'), a => {
      const box = a.getBoundingClientRect()
      const x = (box.x + box.width * .8 - rect.x) * img.width / rect.width
      const patch = ctx.getImageData(Math.floor(x)-1,Math.floor(img.height/2)-1,3,3).data
      let level = 0
      for(let i=0;i<patch.length;i+=4) level += patch[i+1]
      return Math.round(level/9)
    })
    return levels
  },png.toString('base64'))
}

async function surfaces(page) {
  const result = await page.evaluate(() => {
    const cards = Array.from(document.querySelectorAll('.lab-card')).filter(c=>c.clientWidth)
    const cramped = cards.filter(c=>c.scrollWidth>c.clientWidth+1).map(c=>c.id)
    const flat = []
    for (const [query,pseudo] of [['#C01 [data-clear]','::before'],['#C06 .vq-step','::before'],
      ['#C24 .vq-field'],['#C25 button.vq-field'],['#C36 .vq-format','::before']]) {
      const el = document.querySelector(query)
      const style = getComputedStyle(el,pseudo)
      const bg = getComputedStyle(el.closest('.lab-card')).backgroundColor
      const rgb = s => s.match(/[\d.]+/g).slice(0,3).map(Number)
      if (Math.abs(rgb(bg)[1]-rgb(style.backgroundColor)[1]) < 10) flat.push(query)
    }
    return { cards:cards.length, cramped, flat, canvases:document.querySelectorAll('.lab-card canvas').length }
  })
  assert.deepEqual(result,{ cards:74, cramped:[], flat:[], canvases:0 })
}

async function changeDuringDrag(page,bar) {
  await bar.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  await selectTier(page,'L1','C10 drag')
  const {x,y,width,height} = await bar.locator('a').first().boundingBox()
  await page.mouse.move(x+width/2,y+height/2)
  await page.mouse.down()
  try {
    await bar.locator('canvas').waitFor({state:'attached'})
    await page.mouse.move(x+width*1.75,y+height/2,{steps:4})
    await selectTier(page,'L0','C10 active fallback')
    await bar.locator('canvas').waitFor({state:'detached'})
    const index = () => bar.evaluate(el => Number(el.style.getPropertyValue('--vq-index')))
    assert(Math.abs(await index()-1.25)<.04,'Dropping optics must keep the tracked slot')
    await page.mouse.move(x+width*2.5,y+height/2)
    assert(Math.abs(await index()-2)<.04)
    await page.keyboard.press('Escape')
    assert.equal(await index(),0)
  } finally { await page.mouse.up() }
}

// The scroll mask can clip an otherwise valid focus outline. Compare
// actual pixels around the list, including both positions of its bar.
async function scrollFocus(page) {
  await page.keyboard.press('Tab')
  for (const id of ['C10','C11','C16']) {
    const region = page.locator('#'+id+' .vq-nav-scroll')
    await region.focus()
    assert(await region.evaluate(el => el.matches(':focus-visible')))
    const stage = page.locator('#'+id+' .lab-stage')
    const pixels = () => stage.screenshot({animations:'disabled'})
    const focused = await pixels()
    const top = await region.evaluate(el => el.scrollTop)
    await region.blur()
    assert(!focused.equals(await pixels()),id+' must show keyboard focus through its mask')
    assert.equal(await region.evaluate(el => el.scrollTop),top)
  }
}

async function reflow(page) {
  await page.setViewportSize({width:320,height:750})
  await scrollFocus(page)
  await page.evaluate(() => { document.documentElement.style.fontSize='200%' })
  const positions = () => page.evaluate(async () => {
    for (let n=0;n<4;n++) await new Promise(requestAnimationFrame)
    // Also check absolute document positions. A stable offset inside a grid
    // alone would miss a shift of the entire group as it re-enters the page.
    return Array.from(document.querySelectorAll('.lab-card')).flatMap(el =>
      [el.offsetTop, el.getBoundingClientRect().top + scrollY])
  })
  const initial = await positions()
  for(const id of ['C37','C10','C01']) {
    const card = page.locator('#'+id)
    await card.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
    const after = await positions()
    assert(after.every((top,i)=>Math.abs(top-initial[i])<=1), 'Card positions shifted on scroll to '+id)
    assert(await card.evaluate(el => {
      const r = el.getBoundingClientRect()
      return r.bottom > 0 && r.top < innerHeight
    }), id + ' missed its scroll target')
  }
}

// Inspect the same style change as the interaction. A 100 ms transition
// can finish between the click and a second automation request.
async function feedback(page) {
  const button = page.locator('#C01 [data-clear]')
  await button.scrollIntoViewIfNeeded()
  const pulse = await button.evaluate(async el => {
    const root = document.documentElement
    const press = () => el.dispatchEvent(new KeyboardEvent('keydown', { key:'Enter', bubbles:true }))
    press()
    const held = el.hasAttribute('data-vq-pulse')
    const lights = el.matches('[data-vq-lit],[data-vq-shine],[data-vq-flex]')
    root.dataset.motion = 'reduce'
    await Promise.resolve()
    const cancelled = !el.hasAttribute('data-vq-pulse')
    press()
    const reduced = el.hasAttribute('data-vq-pulse')
    root.dataset.motion = 'full'
    return { held, lights, cancelled, reduced }
  })
  assert.deepEqual(pulse,{ held:true, lights:false, cancelled:true, reduced:false })

  for (const [id,trigger,icon,property] of [
    ['C33','.vq-page-dot[href="#C33-2"]','.vq-page-strip','transform'],
    ['C49','.vf-password button','.vf-password button svg','opacity'],
    ['C50','[data-open]','dialog','vq-panel-enter'],
    ['C60','details:nth-child(2) summary','details:nth-child(2) summary svg:last-child','rotate'],
    ['C64','[data-item="2"]','[data-item="2"] i','scale'],
    ['C65','details:nth-child(2) summary','details:nth-child(2) summary svg','transform']
  ]) {
    const card = page.locator('#'+id)
    await card.scrollIntoViewIfNeeded()
    const [running,remaining] = await card.evaluate((el,[trigger,icon]) => {
      const target = el.querySelector(icon)
      const root = document.documentElement
      const properties = () => target.getAnimations().map(a=>a.transitionProperty || a.animationName)
      target.getBoundingClientRect()
      el.querySelector(trigger).click()
      const running = properties()
      root.dataset.motion = 'reduce'
      const remaining = properties()
      if (target.matches('dialog')) target.close()
      root.dataset.motion = 'full'
      return [running,remaining]
    },[trigger,icon])
    assert(running.includes(property),id+' expected '+property+' in '+running)
    assert.deepEqual(remaining,[],id+' transition continued after reducing motion')
  }
}

async function menuFade(page) {
  const card = page.locator('#C19')
  await card.evaluate(el => el.scrollIntoView({ block:'center', behavior:'instant' }))
  const sample = await card.evaluate(el => {
    const button = el.querySelector('.vq-menu-source'), menu = el.querySelector('#vq-file')
    button.click()
    const fade = menu.getAnimations().find(a=>a.animationName==='vq-panel-enter')
    if (!fade || fade.effect.getTiming().duration !== 100) throw Error('Expected a 100 ms L0 menu fade')
    fade.pause()
    fade.currentTime = fade.effect.getTiming().duration / 2
    const opacity = Number(getComputedStyle(menu).opacity)
    const focused = menu.contains(document.activeElement)
    const glass = menu.querySelector('.vq-menu-outline,canvas,[data-vq-shine]')
    menu.dispatchEvent(new KeyboardEvent('keydown', { key:'Escape', bubbles:true }))
    const trail = document.querySelector('.vq-menu-after')
    const first = trail?.getAnimations()[0]?.effect.getKeyframes()[0].opacity
    return { opacity, focused, glass:!!glass, hidden:menu.hidden, restored:document.activeElement===button,
      inert:trail?.inert, first:Number(first) }
  })
  assert(sample.opacity > .72 && sample.opacity < 1,JSON.stringify(sample))
  assert(Math.abs(sample.first - sample.opacity) < .01,JSON.stringify(sample))
  assert(sample.focused && sample.restored && sample.hidden && sample.inert && !sample.glass,JSON.stringify(sample))
  await page.locator('.vq-menu-after').waitFor({state:'detached'})
}

export async function check(page) {
  const bar = page.locator('#C10 nav')
  await changeDuringDrag(page,bar)
  for (const theme of ['light','dark']) {
    if (theme==='dark') await page.locator('#lab-theme').click()
    await selectTier(page,'L1','C10 layout')
    await page.evaluate(() => document.fonts.ready)
    const centers = await slots(bar)
    await selectTier(page,'L0','C10 selection')
    assert.deepEqual(await slots(bar),centers,'Changing quality moved hit targets')
    await surfaces(page)
    for (const index of [0,2]) {
      const link = bar.locator('a').nth(index)
      await link.click()
      assert.equal(await link.getAttribute('aria-current'),'page')
      assert(await link.locator('path[data-vq-filled]').isVisible())
      assert.equal(await bar.locator('path:visible').count(),4)
      const levels = await selection(bar)
      console.log('L0 rail', theme, index, levels)
      assert(levels.every((n,i)=>i===index || Math.abs(n-levels[index])>=14),'Selection lost its surface')
    }
  }
  await feedback(page)
  await menuFade(page)
  await scrollFocus(page)
  await reflow(page)
}
