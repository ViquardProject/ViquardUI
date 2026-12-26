import assert from 'node:assert/strict'

async function toggleList(page) {
  const folder = page.locator('#C14 details').first()
  await folder.scrollIntoViewIfNeeded()
  const state = await folder.evaluate(async el => {
    const title = el.querySelector('summary'), list = el.querySelector('.vq-nav-list')
    const height = () => list.getBoundingClientRect().height
    const full = height()
    title.click()
    const fold = list.getAnimations()[0]
    if (!fold) return { full, missing: true }
    fold.pause()
    fold.currentTime = fold.effect.getTiming().duration * .48
    const part = height()
    const inert = list.inert
    title.click()
    const start = height()
    const reopening = list.getAnimations()[0]
    reopening.finish()
    await reopening.finished
    return { full, part, start, inert, final: height(), opened: el.open, indexable: !list.inert }
  })
  assert(state.full > 80 && state.inert && state.part < state.full && state.part > 1, JSON.stringify(state))
  assert(Math.abs(state.part - state.start) < 1)
  assert(state.opened && state.indexable && state.final === state.full)
  await folder.locator('summary').press('Enter')
  await folder.locator('button').first().waitFor({ state:'hidden' })
  await folder.locator('summary').press('Enter')
  await folder.locator('button').last().waitFor()
  // The revealed row is already visible while the grid above C20 is
  // still expanding. Wait for the height animation to finish.
  await folder.locator('.vq-nav-list').evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)))
}

async function settings(page) {
  const sheet = page.locator('#lab-settings')
  const trigger = page.locator('#lab-options')
  await page.locator('#lab-theme').click()
  await trigger.click()
  await page.locator('#lab-tint').press('Home')
  await page.waitForFunction(() => document.querySelector('#lab-tint-value').textContent === '0%')
  const canvas = sheet.locator('canvas[data-setting-glass]')
  await canvas.waitFor()
  await sheet.evaluate(el => Promise.all(el.getAnimations().map(a=>a.finished)))
  const read = () => canvas.evaluate(el => {
    const { width:w,height:h } = el
    const data = el.getContext('2d').getImageData(0,0,w,h).data
    let edge=0, inside=0
    for(let i=0;i<w*h;i++){
      const alpha = data[4*i+3]
      if (i%w<3 || i%w>=w-3) edge = Math.max(alpha,edge)
      else if (i%w>w*.2 && i%w<w*.8 && i/w>h*.2 && i/w<h*.8) inside = Math.max(alpha, inside)
    }
    return { edge, inside, w, h, pixels:el.toDataURL() }
  })
  assert.match(await sheet.evaluate(el=>getComputedStyle(el).backgroundColor), /^rgb\(/)
  const initial = await read()
  assert(initial.edge>initial.inside && initial.inside>0 && initial.w*initial.h<44000)
  await page.evaluate(()=>scrollBy(0,198))
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  const next = await read()
  assert(initial.pixels!==next.pixels,'A stationary sheet must respond to the scrolling content')
  await page.locator('#lab-tint').press('End')
  await page.waitForFunction(() => document.querySelector('#lab-tint-value').textContent === '100%')
  await page.evaluate(()=>new Promise(requestAnimationFrame))
  assert((await read()).inside < initial.inside)
  await page.locator('#lab-solid').check()
  await canvas.waitFor({state:'detached'})
  await page.locator('#lab-system').click()
  await canvas.waitFor()
  await trigger.evaluate(b=>{b.click();b.click()})
  assert.equal(await trigger.getAttribute('aria-expanded'),'true')
  const leaving = await sheet.evaluate(el=>{
    const button = document.querySelector('#lab-options')
    button.click()
    return [el.inert,el.hidden,el.getAnimations().length]
  })
  assert(leaving[0] && !leaving[1] && leaving[2]>0)
  await sheet.waitFor({state:'hidden'})
  assert.equal(await canvas.count(),0)
}

async function pressDuringScroll(page, trigger, delta) {
  // Firefox can deliver the previous scroll-into-view's notification
  // between pointerdown and click, when the viewport is already still.
  await page.evaluate(dy => {
    window.addEventListener('pointerdown', () => {
      if (dy) scrollBy({top:dy,behavior:'instant'})
      document.dispatchEvent(new Event('scroll'))
    },{once:true})
  },delta)
  await trigger.click()
}

async function exits(page) {
  for (const [id,selector] of [['C20','section'],['C22','dialog'],['C23','dialog']]) {
    const trigger = page.locator('#'+id+' [aria-expanded]').first()
    const layer = page.locator('#'+id+' '+selector)
    if (id==='C20') {
      // Leave sufficient room on both sides for the real 10px anchor
      // travel. A viewport-clamped panel cannot follow its trigger.
      await trigger.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
      await pressDuringScroll(page,trigger,0)
    }
    else await trigger.click()
    await layer.evaluate(el=>Promise.all(el.getAnimations().map(a=>a.finished)))
    if(id==='C20'){
      // Keep both readings in the same viewport and coordinate system.
      const geometry = () => {
        const a = document.querySelector('#C20 [aria-expanded]').getBoundingClientRect()
        const panel = document.querySelector('#C20 section')
        const p = panel.getBoundingClientRect()
        const gap = panel.dataset.side === 'above' ? a.y - p.bottom : p.y - a.bottom
        return { y:p.y, width:p.width, height:p.height, anchor:a.y, gap, top:panel.style.top, scrollY }
      }
      const start = await page.evaluate(geometry)
      assert(start.width && start.height,'C20 must open when the viewport did not move during the press')
      assert(Math.abs(start.gap-14)<1.5,JSON.stringify(start))
      await page.evaluate(()=>scrollBy({top:10,behavior:'instant'}))
      try {
        await page.waitForFunction(y=>Math.abs(document.querySelector('#C20 section').getBoundingClientRect().y-y)>5,start.y)
      } catch (error) {
        console.error('C20 anchor follow',start,await page.evaluate(geometry))
        throw error
      }
      const end = await page.evaluate(geometry)
      const moved = start.anchor-end.anchor
      assert(Math.abs(moved-10)<1, 'Anchor did not move by 10px')
      assert(Math.abs(end.y-start.y+moved)<1.5 && Math.abs(end.gap-14)<1.5,JSON.stringify(end))
    }
    const retreat = await layer.evaluate(el=>{
      el.querySelector('[data-safe],[data-close]').click()
      return el.getAnimations().some(a=>a.effect.getKeyframes().some(f=>f.opacity==='0' && f.computedOffset===1))
    })
    assert(retreat,id+' should animate back')
    await layer.waitFor({ state:'hidden' })
    await page.waitForFunction(id=>document.activeElement===document.querySelector('#'+id+' [aria-expanded]'),id)
    if (id==='C20') {
      await pressDuringScroll(page,trigger,1)
      assert.equal(await trigger.getAttribute('aria-expanded'),'false','a real scroll must cancel the press')
    }
  }
}

export async function check(page) {
  await page.locator('[data-grade=L1]').evaluate(el=>el.click())
  await settings(page)
  await toggleList(page)
  await exits(page)
  // The first reset restores the system policy. Another one may reset
  // tint but must not invalidate all the glass surfaces again.
  const duplicate = await page.evaluate(() => {
    const reset = document.getElementById('lab-system')
    reset.click()
    const changes = new MutationObserver(() => {})
    changes.observe(document.documentElement, {
      attributeFilter:['data-theme','data-solid','data-motion','data-contrast','data-tier']
    })
    reset.click()
    const records = changes.takeRecords()
    changes.disconnect()
    return records.map(change => change.attributeName)
  })
  assert.deepEqual(duplicate,[])
}
