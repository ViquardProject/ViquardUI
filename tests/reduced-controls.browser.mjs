import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

// The material tier does not select the user's motion policy. Exercise
// the same visible state changes from a clean page under both policies.
export async function check(page) {
  const url = new URL(page.url())
  url.searchParams.set('tier','L0')
  url.hash = ''
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForSelector('html[data-tier=L0][data-motion=reduce]')
  await controls(page,'reduce')
  await page.emulateMedia({ reducedMotion: 'no-preference' })
  await page.goto(url.href)
  await page.waitForSelector('html[data-ready=true][data-tier=L0][data-motion=full]')
  await controls(page,'full')
  url.searchParams.set('tier','L1')
  url.searchParams.set('glass','1')
  await page.goto(url.href)
  await page.waitForSelector('html[data-ready=true][data-tier=L1][data-motion=full]')
  await controls(page,'full','L1')
}

async function controls(page,motion,tier='L0') {
  const ids = await page.locator('.lab-card').evaluateAll(cards => cards.map(el=>el.id).sort())
  assert.deepEqual(ids, Array.from({length:37}, (_,i) => 'C'+String(i+1).padStart(2,'0')))
  for (const id of ids) {
    const root = page.locator('#'+id+' .lab-stage')
    await root.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    if (tier==='L1') await selectTier(page,tier,id)
    assert.equal(await page.locator('html').getAttribute('data-tier'),tier,id)
    assert.equal(await page.locator('html').getAttribute('data-motion'),motion,id)
    try { await exercise(page,root,id) }
    catch (error) { throw new Error(id+' motion='+motion+': '+error.message, {cause:error}) }
  }
  if (tier==='L0') assert.equal(await page.locator('.lab-card canvas:visible').count(),0)
  const violations = await page.evaluate(tier=>{
    const errors = []
    for (const node of document.querySelectorAll('.lab-card,.lab-card *')) {
      for (const pseudo of [null,'::before','::after']) {
        const style = getComputedStyle(node,pseudo)
        const backdrop = style.backdropFilter || style.webkitBackdropFilter || 'none'
        if (style.filter.includes('blur(') || tier==='L0' && !/^(none|blur\([1-6]px\))$/.test(backdrop)) {
          errors.push([node.closest('.lab-card').id,node.tagName,pseudo,style.filter,backdrop])
        }
      }
    }
    return errors
  },tier)
  assert.deepEqual(violations,[])
  console.log(tier,'controls checked',motion,ids.length,'foreground filters checked')
}

async function exercise(page,root,id) {
  const el = (selector,index=0) => root.locator(selector).nth(index)
  const click = (selector,index) => el(selector,index).click()
  const key = (selector,key,index) => el(selector,index).press(key)
  const attr = (selector,attr,index) => el(selector,index).getAttribute(attr)
  const text = (selector,index) => el(selector,index).innerText()
  const val = (selector,index) => el(selector,index).inputValue()
  const shown = selector => el(selector).waitFor({state:'visible'})
  const esc = () => page.keyboard.press('Escape')
  const pressed = async(selector,index) => assert.equal(await attr(selector,'aria-pressed',index),'true')
  switch (id) {
    case 'C01':
      await click('[aria-pressed]')
      await pressed('[aria-pressed]')
      return
    case 'C02':
      await click('[aria-pressed]',1)
      await pressed('[aria-pressed]',1)
      return
    case 'C03':
      await key('input','Space')
      assert.equal(await el('input').isChecked(),false)
      return
    case 'C04':
      await key('input[type=range]','End')
      assert.equal(await val('input[type=range]'),'100')
      return
    case 'C05':
      await key('input[type=range]','End')
      assert.equal(await val('input[type=range]'),await val('input[type=range]',1))
      return
    case 'C06':
      await click('[data-action=up]')
      assert.equal(await val('input'),'4')
      return
    case 'C07':
      await click('[data-all]')
      assert.equal(await root.locator('[data-choice]:checked').count(),2)
      return
    case 'C08':
      await click('.vq-adjust-slot')
      assert.equal(await val('input:checked'),'日')
      return
    case 'C09':
      await click('[role=tab]',1)
      assert.equal(await attr('[role=tab]','aria-selected',1),'true')
      return
    case 'C10':
      await click('[data-key=heart]')
      assert.equal(await text('strong'),'收藏夹')
      return
    case 'C11': {
      const previous = await text('[aria-current]')
      await click('button')
      assert.notEqual(previous,await text('[aria-current]'))
      return
    }
    case 'C12':
      await click('[role=toolbar] button')
      await el('input').fill('测试')
      await key('input','Escape')
      assert.equal(await val('input'),'蓝色时刻')
      return
    case 'C13':
      await click('nav button',1)
      assert.equal(await text('strong'),'已收藏')
      return
    case 'C14':
      await click('summary',1)
      await shown('details:nth-of-type(2) button')
      return
    case 'C15':
      await click('[aria-controls=vq-searchbar]')
      await shown('input')
      await esc()
      await el('input').waitFor({state:'hidden'})
      return
    case 'C16':
      assert.equal(await attr('[data-seek]','aria-expanded'),'true')
      await click('[data-seek]')
      assert.equal(await attr('[data-seek]','aria-expanded'),'false')
      return
    case 'C17':
      await click('nav a')
      await shown('article')
      await click('article a')
      await shown('nav')
      return
    case 'C18':
      await key('.vq-nav-scroll','End')
      await page.waitForFunction(()=>document.querySelector('#C18 .vq-nav-scroll').scrollTop>0)
      return
    case 'C19':
      await click('.vq-menu-source')
      await shown('[role=menu]')
      await esc()
      await el('[role=menu]').waitFor({state:'hidden'})
      return
    case 'C20':
      await click('button')
      await shown('section')
      await click('[data-close]')
      await el('section').waitFor({state:'hidden'})
      return
    case 'C21':
      await el('button').focus()
      await shown('[role=tooltip]')
      await esc()
      await el('[role=tooltip]').waitFor({state:'hidden'})
      return
    case 'C22':
      await click('button')
      await shown('dialog')
      assert.equal(await page.locator(':focus').getAttribute('value'),'cancel')
      await esc()
      await el('dialog').waitFor({state:'hidden'})
      return
    case 'C23':
      await click('button')
      await shown('dialog')
      await esc()
      // The modal owns keyboard focus through its animated dismissal.
      // Do not send the next form's input to the still-modal document.
      await el('dialog').waitFor({state:'hidden'})
      assert.equal(await text('output'),'当前城市 · 杭州')
      return
    case 'C24':
      await el('#vq-password').fill('demo')
      assert.equal(await val('#vq-password'),'demo')
      await click('.vq-password button')
      assert.equal(await attr('#vq-password','type'),'text')
      assert.equal(await val('#vq-password'),'demo')
      return
    case 'C25':
      await el('input').fill('杭')
      await key('input','ArrowDown')
      await key('input','Enter')
      assert.equal(await val('input'),'杭州')
      return
    case 'C26':
      await el('input').fill('2028-03-02T09:00')
      await click('[type=submit]')
      assert.equal(await attr('input','aria-invalid',1),'true')
      await click('[type=reset]')
      assert.equal(await val('input'),'2028-02-29T09:00')
      return
    case 'C27':
      await el('input').setInputFiles({name:'sample.png',mimeType:'image/png',buffer:Buffer.from('test')})
      await click('button')
      await click('button',1)
      assert.match(await text('[role=status]'),/取消/)
      return
    case 'C28':
      await click('button')
      await click('button',1)
      assert.equal(await text('small'),'已取消')
      return
    case 'C29':
      await click('button')
      await click('button',1)
      assert.match(await text('[role=status]'),/还原/)
      return
    case 'C30':
      await click('.vq-data-query button')
      await root.getByText(/已恢复/).waitFor()
      assert.equal(await val('input'),'手记')
      return
    case 'C31':
      await click('label',1)
      assert(await el('input',1).isChecked())
      return
    case 'C32':
      await click('th button',1)
      assert.equal(await attr('[aria-sort]','aria-sort'),'ascending')
      assert.equal(await text('tbody th'),'提案')
      return
    case 'C33':
      await key('.vq-page-dot','Enter',1)
      assert.equal(await attr('[aria-current]','href'),'#C33-2')
      return
    case 'C34':
      await key('[role=separator]','End')
      assert.equal(await attr('[role=separator]','aria-valuenow'),'75')
      return
    case 'C35':
      await click('[data-down]')
      assert.equal(await text('[data-name]'),'调研')
      return
    case 'C36':
      await click('[data-command=bold]')
      await pressed('[data-command=bold]')
      return
    case 'C37':
      await click('[aria-controls=vq-thread-menu]')
      await shown('[role=menu]')
      await esc()
      await el('[role=menu]').waitFor({state:'hidden'})
      return
    default: assert.fail('Missing reduced motion case for '+id)
  }
}
