import assert from 'node:assert/strict'

async function longList(page, group, more) {
  await page.setViewportSize({width:320,height:320})
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.locator('#lab-code').evaluate(editor => {
    document.documentElement.style.overflowAnchor = 'none'
    const labels = Array.from({length:36},(_,i)=>'旅行照片 ' + (i+1))
    editor.value = JSON.stringify({...JSON.parse(editor.value),labels})
    editor.dispatchEvent(new Event('input',{bubbles:true}))
  })
  const reachable = async item => assert(await item.evaluate(el => {
    const r = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2))
  }))
  await more.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await more.press('Enter')
  assert.equal(await group.locator('.vq-tag:visible').count(),36)
  const revealed = group.locator('.vq-tag [aria-pressed]').nth(1)
  assert(await revealed.evaluate(el=>el===document.activeElement))
  await reachable(revealed)
  await more.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await more.click()
  assert.equal(await more.getAttribute('aria-expanded'),'false')
  await reachable(more)
}

export async function check(page) {
  const card = page.locator('#C75')
  const group = card.locator('.vq-tags').last()
  const more = group.locator('[data-tag-more]')
  const first = group.locator('[aria-pressed]').first()
  const items = group.locator('.vq-tag')
  await card.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  assert.equal(await card.locator('.vq-tags').first().locator('button:visible').count(),0)
  assert.equal(await items.count(),6)
  assert.equal(await first.getAttribute('aria-pressed'),'true')
  // Undo during the same task must also retire the outgoing material.
  const ghosts=await group.evaluate(async root=>{
    for (let i=0;i<3;i++) {
      root.querySelector('[data-tag-remove]').click()
      root.querySelector('[data-tag-undo]').click()
    }
    await Promise.resolve()
    return root.querySelectorAll('.vq-chip-retreat').length
  })
  assert.equal(ghosts,0)
  await first.press('Space')
  assert.equal(await first.getAttribute('aria-pressed'),'false')
  const stage = card.locator('.lab-stage')
  await stage.evaluate(el=>{ el.style.inlineSize='320px'; el.style.alignSelf='center' })
  await page.waitForFunction(()=>{
    const row=document.querySelector('#C75 .vq-tags[data-limit]')
    const items=[...row.querySelectorAll('.vq-tag:not([hidden])')]
    const top=items[0]?.getBoundingClientRect().top
    const button=row.querySelector('[data-tag-more]')
    return items.length>0 && !button.hidden && Math.abs(button.getBoundingClientRect().top-top)<8
  })
  await more.click()
  assert.equal(await group.locator('.vq-tag:visible').count(),6)
  const tail = items.last().locator('[aria-pressed]')
  await tail.press('Enter')
  await stage.evaluate(el=>{ el.style.inlineSize='160px'; el.style.alignSelf='center' })
  await page.waitForFunction(()=>document.querySelector('#C75 .lab-stage').clientWidth===160)
  assert(await tail.evaluate(el=>el===document.activeElement && !el.closest('[hidden]')))
  await tail.press('Delete')
  assert.equal(await items.count(),5)
  assert(await group.evaluate(el=>el.contains(document.activeElement)))
  await group.locator('[data-tag-remove]').first().click()
  assert.equal(await items.count(),4)
  const undo = group.locator('[data-tag-undo]')
  await undo.click()
  await undo.click()
  assert.equal(await items.count(),6)
  assert.deepEqual(await items.locator('bdi').allTextContents(),['人像','街拍','建筑','黑白','日出','风光'])
  assert.equal(await tail.getAttribute('aria-pressed'),'true')
  await more.click()
  assert.equal(await more.getAttribute('aria-expanded'),'false')
  assert.equal(await group.locator('.vq-tag:visible').count(),1)
  assert(await stage.evaluate(el=>el.scrollWidth<=el.clientWidth+1))
  for (let i=0;i<6;i++) await group.locator('[data-tag-remove]').first().press('Backspace')
  assert(await undo.evaluate(el=>el===document.activeElement))
  await undo.press('Enter')
  assert.equal(await items.count(),1)
  await stage.evaluate(el=>{ el.style.inlineSize=''; el.style.alignSelf='' })
  await card.locator('.lab-reset').click()
  assert.equal(await items.count(),6)
  assert(await undo.isHidden())
  const search = page.locator('#lab-search')
  await search.fill('Tag')
  await search.press('Enter')
  await page.locator('#lab-example #C75').waitFor()
  await longList(page,group,more)
}
