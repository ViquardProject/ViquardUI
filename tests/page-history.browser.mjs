import assert from 'node:assert/strict'

export async function check(page) {
  const card=page.locator('#C33')
  const offline=card.locator('[data-offline]')
  const input=card.locator('[data-jump]')
  const retry=card.locator('[data-retry]')
  const jump=async n=>{
    await input.fill(String(n))
    await input.press('Enter')
    await shown(n)
  }
  const shown=async n=>{
    await card.locator('[data-page="'+n+'"][aria-current=page]').waitFor({state:'attached'})
    assert.match(await card.locator('[data-results]').textContent(),new RegExp('第 '+n+' 页'))
    assert.equal(new URL(page.url()).hash,'#C33-notes-'+n)
  }
  const failBack=async()=>{
    await offline.check()
    await page.evaluate(()=>history.back())
    await retry.waitFor()
    await shown(28)
    assert.match(await card.locator('[role=status]').textContent(),/26/)
  }

  // The gallery toggle does not add an example query parameter.
  const toggle=card.locator('.lab-example')
  await toggle.evaluate(node=>node.scrollIntoView({block:'center',behavior:'instant'}))
  await toggle.click()
  await card.locator('[data-page="24"][aria-current]').waitFor({state:'attached'})
  await jump(26)
  await jump(28)
  const length=await page.evaluate(()=>history.length)
  await failBack()
  await retry.click()
  await shown(26)
  assert.equal(await page.evaluate(()=>history.length),length)
  assert.ok(await input.evaluate(el=>el===document.activeElement))
  await page.evaluate(()=>history.forward())
  await shown(28)

  // Selecting the already visible page clears the failed attempt and leaves
  // a usable address. A fresh direct load must mount the matching variant.
  await failBack()
  await card.locator('[aria-current=page]').click()
  await shown(28)
  assert.ok(await retry.isHidden())
  await jump(26)
  await page.reload()
  await page.waitForSelector('html[data-ready=true]')
  await shown(26)
  await page.evaluate(()=>{location.hash='#C33-2'})
  await card.locator('[href="#C33-2"][aria-current=page]').waitFor({state:'attached'})
  assert.equal(await input.count(),0)
  await page.evaluate(()=>history.back())
  await shown(26)

  // Cancel the pending traversal after the pager has begun loading. Page 30
  // must remain visible and one more Back must still reach page 26.
  await jump(28)
  await jump(30)
  const pending=await page.evaluate(()=>new Promise(resolve=>{
    window.addEventListener('popstate',()=>{
      const card=document.querySelector('#C33')
      const busy=card.querySelector('[data-results]').getAttribute('aria-busy')
      card.querySelector('[data-jump]').dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',bubbles:true}))
      resolve(busy)
    },{once:true})
    history.back()
  }))
  assert.equal(pending,'true')
  await shown(30)
  assert.equal(await card.locator('[data-results]').getAttribute('aria-busy'),null)
  assert.ok(await retry.isHidden())
  await page.evaluate(()=>history.back())
  await shown(26)
}
