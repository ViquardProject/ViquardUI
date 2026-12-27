import assert from 'node:assert/strict'

export async function check(page) {
  const browser = page.context().browser()
  const native = await browser.newPage({javaScriptEnabled:false,viewport:{width:320,height:800}})
  try {
    native.setDefaultTimeout(5000)
    await native.goto(page.url())
    const cards = native.locator('.lab-card .lab-native:visible')
    assert.equal(await cards.count(),37)
    assert.equal(await native.locator('.lab-stage:visible,.lab-card-actions:visible').count(),0)
    assert.deepEqual(await cards.evaluateAll(nodes=>nodes.filter(node=>node.scrollWidth>node.clientWidth+1)
      .map(node=>node.closest('.lab-card').id)),[])
    for (const [hash,text] of [['C10-heart','收藏夹'],['C17-0','松林'],['C17-list','河谷'],['C33-2','提案']]) {
      await native.locator('#'+hash.slice(0,3)+' .lab-native a[href="#'+hash+'"]:visible').click()
      const target = native.locator('#'+hash)
      assert(await target.isVisible())
      assert((await target.innerText()).includes(text))
    }
    await native.goBack()
    assert.equal(new URL(native.url()).hash,'#C17-list')
    await controls(native)
    assert.equal(await native.locator('#C23 .lab-native select').inputValue(),'北京')
  } finally { await native.close() }
  await page.locator('#lab-options').click()
  const available = await page.locator('html').evaluate(el=>el.hasAttribute('data-recording'))
  assert.equal(await page.locator('#lab-compare').isVisible(),available)
  assert.equal(await page.locator('#lab-compare').getAttribute('href'),available?'compare.html':null)
  assert.equal(await page.locator('#lab-no-recording').isVisible(),!available)
}

// The script-free page uses native form state and disclosures. Never
// advertise network actions, media playback or destructive confirmations.
async function controls(page) {
  const card = id => page.locator('#'+id+' .lab-native')
  for (const id of ['C01','C02','C03','C07','C08','C21','C29']) {
    const item = card(id).locator('input').first()
    const before = await item.isChecked()
    await item.click()
    assert.equal(await item.isChecked(),!before,id)
  }
  await card('C29').locator('button').click()
  assert(!await card('C29').locator('input').isChecked())
  await card('C04').locator('input').press('End')
  assert.equal(await card('C04').locator('input').inputValue(),'100')
  const fields = {C05:'20',C06:'8',C12:'旅行',C15:'海岸',C24:'小林',C25:'北京',
    C26:'2028-03-01T06:30',C35:'2',C36:'笔记'}
  for (const [id,value] of Object.entries(fields)) {
    const field = card(id).locator('input,textarea').first()
    await field.fill(value)
    assert.equal(await field.inputValue(),value,id)
  }
  await card('C26').locator('button').click()
  assert.equal(await card('C26').locator('input').first().inputValue(),'2028-02-29T09:00')
  for (const id of ['C09','C13','C14','C19','C20','C22','C34','C37']) {
    const details = card(id).locator('details').first()
    await details.locator('summary').first().click()
    assert(await details.evaluate(el=>el.open),id)
    assert((await details.innerText()).includes('\n'),id)
  }
  for (const id of ['C16','C23','C31']) {
    const list = card(id).locator('select')
    await list.selectOption({index:1})
    assert.equal(await list.evaluate(el=>el.selectedIndex),1,id)
  }
  for (const id of ['C11','C30']) {
    await card(id).locator('a[href="#C17"]').click()
    assert.equal(new URL(page.url()).hash,'#C17',id)
    await page.goBack()
  }
  const view = card('C18').locator('.native-scroll')
  await view.press('End')
  await view.evaluate(el=>{ el.style.scrollBehavior = 'auto'; el.scrollTop = el.scrollHeight })
  assert(await view.evaluate(el=>el.scrollTop>0))
  const input = card('C27').locator('input')
  await input.setInputFiles({name:'test.png',mimeType:'image/png',buffer:Buffer.from('fixture')})
  assert.equal(await input.evaluate(el=>el.files.length),1)
  assert.equal(await card('C28').locator('progress').getAttribute('value'),'0')
  assert.equal(await card('C32').locator('tbody tr').count(),6)
}
