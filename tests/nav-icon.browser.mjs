import assert from 'node:assert/strict'
import { retained } from './retained-glass.mjs'
import { selectTier } from './motion-setup.mjs'

const paint = page => page.evaluate(async () => {
  await new Promise(requestAnimationFrame)
  await new Promise(requestAnimationFrame)
})

const material = target => target.evaluate(el => {
  const css = getComputedStyle(el, '::before')
  return css.backdropFilter || css.webkitBackdropFilter || 'none'
})

async function face(item) {
  const box = await item.boundingBox()
  // CSS dimensions are exact. Gecko returns fractional viewport offsets.
  const compact = await item.evaluate(el => el.matches('.vq-actions .vq-nav-icon') &&
    matchMedia('(min-width:901px) and (pointer:fine) and (not (any-pointer:coarse))').matches)
  const size = compact ? 34 : 44
  assert.deepEqual(await item.evaluate(el => [el.offsetWidth,el.offsetHeight]),[size,size])
  const glyph = await item.locator('svg').boundingBox()
  assert(Math.hypot(glyph.x + glyph.width/2 - box.x - size/2, glyph.y + glyph.height/2 - box.y - size/2) < .55,
    'The glyph must share the centre of its stationary tap target')
  assert.match(await material(item), /saturate/)
}

async function pull(page, item, dx) {
  await item.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  await paint(page)
  const box = await item.boundingBox()
  const x = box.x + box.width/2, y = box.y + box.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x + dx,y)
  await page.waitForFunction(() => {
    const active = document.querySelector('.vq-nav-icon[data-vq-flex=""]')
    if (!active) return false
    return new DOMMatrixReadOnly(getComputedStyle(active,'::before').transform).a > 1.26
  })
  await paint(page)
  const state = await item.evaluate(el => {
    const matrix = new DOMMatrixReadOnly(getComputedStyle(el,'::before').transform)
    return { x:matrix.e, ink:parseFloat(getComputedStyle(el.querySelector('svg')).translate),
      width:matrix.a, height:matrix.d, neighbors:el.parentElement.querySelectorAll('[data-vq-flex]').length }
  })
  assert.equal(state.neighbors,1)
  assert(Math.abs(state.x - state.ink) < .1 && state.width > state.height, JSON.stringify(state))
  assert(state.x * Math.sign(dx) > 7 && Math.abs(state.x) < 16, JSON.stringify(state))
  assert.deepEqual(await item.boundingBox(),box)
}

async function release(page, item) {
  await page.mouse.up()
  await item.evaluate(async el => {
    const deadline = performance.now() + 1800
    while (el.hasAttribute('data-vq-flex') && performance.now() < deadline) await new Promise(requestAnimationFrame)
  })
  assert.equal(await item.getAttribute('data-vq-flex'),null)
  await paint(page)
}

// A coloured rule runs under both glass controls. The left edge must leave
// its old position and the right edge of the same lens must stretch farther.
async function stripe(surface) {
  return surface.evaluate(canvas => {
    const {width,height} = canvas
    const data = canvas.getContext('2d').getImageData(0,0,width,height).data
    const xs = []
    for (let p=0; p<data.length; p+=4) {
      const x = (p / 4 % width) * canvas.clientWidth / width
      if (x < 90 && data[p] > 190 && data[p+1] < 55 && data[p+3] > 13) xs.push(x)
    }
    return [Math.min(...xs),Math.max(...xs)]
  })
}

async function title(page) {
  const bar = page.locator('#C11')
  const back = bar.locator('[data-vq-icon=back]')
  const more = bar.locator('[data-vq-icon=more]')
  await face(back)
  await face(more)
  await bar.locator('.vq-nav-scroll').evaluate(el => {
    el.scrollIntoView({block:'center',behavior:'instant'})
    const row = el.querySelector('div:not([data-vq-heading])')
    row.style.borderTop = '3px solid rgb(250, 15, 22)'
    const y = el.parentNode.querySelector('.vq-nav-icon').getBoundingClientRect().top + 22
    el.scrollTop = row.getBoundingClientRect().top - y
  })
  const canvas = bar.locator('.vq-nav-reflection canvas')
  await canvas.waitFor()
  await paint(page)
  const rest = await stripe(canvas)
  await pull(page,back,102)
  const held = await stripe(canvas)
  assert(rest[1] - rest[0] > 35 && held[0] > rest[0]+2 && held[1] > rest[1]+11,
    'The refracted stripe must follow the stretched edge ' + JSON.stringify({rest,held}))
  assert.equal(await more.getAttribute('data-vq-flex'),null)
  await release(page,back)
  assert.deepEqual(await stripe(canvas),rest)
  assert.equal(await bar.locator('strong').innerText(),'导航')
  await retained(canvas)
  await more.press('Enter')
  await page.locator('#vq-path').waitFor()
  await page.keyboard.press('Escape')
  await page.locator('#vq-path').waitFor({state:'hidden'})
}

async function preferences(page) {
  const item = page.locator('#C01 .vq-nav-icon')
  await face(item)
  if (page.context().browser().browserType().name() === 'chromium') {
    assert.match(await material(item),/vq-icon-bevel/)
    assert.equal(await page.locator('#vq-pane-bevel').count(),0)
  }
  await pull(page,item,-96)
  await release(page,item)
  assert.equal(await item.getAttribute('aria-pressed'),'false')
  await item.press('Space')
  assert.equal(await item.getAttribute('aria-pressed'),'true')
  await selectTier(page,'L2','active icon')
  await paint(page)
  await face(item)
  assert((await page.locator('#vq-icon-bevel').count()) <= 1)
  for (const [name,value] of [['tier','L0'],['motion','reduce'],['solid','true'],['contrast','true']]) {
    const old = await page.evaluate(([key,v]) => {
      const data = document.documentElement.dataset
      const previous = data[key]
      data[key] = v
      return previous
    },[name,value])
    assert.equal(await material(item),'none')
    await page.evaluate(([key,v]) => { document.documentElement.dataset[key] = v },[name,old])
  }
  await selectTier(page,'L1','icon controls')
}

export async function check(page) {
  await preferences(page)
  await title(page)
  await face(page.locator('#C13 [data-fold-rail]'))
  await page.locator('#C15 [aria-controls=vq-searchbar]').click()
  await page.locator('#C15 input').fill('材质')
  const cancel = page.locator('#C15 [data-cancel]')
  await cancel.evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)))
  await face(cancel)
  assert.equal(await page.locator('#C15 button[data-clear].vq-nav-icon').count(),0)
  assert.equal(await page.locator('#C15 button[data-clear]').evaluate(el => getComputedStyle(el,'::before').content),'none')
  await pull(page,cancel,-90)
  await release(page,cancel)
  assert(await page.locator('#C15 input').isVisible())
  await cancel.press('Enter')
  await page.locator('#C15 input').waitFor({state:'hidden'})
  await page.setViewportSize({width:390,height:840})
  const back = page.locator('#C13 [data-back]')
  await back.waitFor()
  await face(back)
  assert.equal(await page.locator('#C13 [data-fold-rail]').isVisible(),false)
}
