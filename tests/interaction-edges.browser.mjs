import assert from 'node:assert/strict'

const focused = locator => locator.evaluate(el => el === document.activeElement)
const center = locator => locator.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))

async function range(page) {
  const card = page.locator('#C05')
  const inputs = card.locator('input[type=range]')
  const numbers = card.locator('input[type=number]')
  const low = inputs.first(), high = inputs.last()
  await center(card)
  await low.press('End')
  const locked = await high.inputValue()
  assert.equal(await low.inputValue(),locked)
  await low.evaluate(input=>input.disabled = true)
  assert(await numbers.first().isDisabled())
  assert(await numbers.last().isEnabled())
  await numbers.first().evaluate(input=>{
    input.value = '0'
    input.dispatchEvent(new Event('change',{bubbles:true}))
  })
  assert.equal(await numbers.first().inputValue(),locked)
  const box = await card.locator('.vq-adjust-path').boundingBox()
  const y = box.y + box.height / 2
  await page.mouse.move(box.x + box.width * Number(locked) / 100,y)
  await page.mouse.down()
  await page.mouse.move(box.x + box.width * .98,y,{steps:5})
  await page.mouse.up()
  assert.equal(await low.inputValue(),locked)
  assert(Number(await high.inputValue()) > Number(locked))
  await high.press('Home')
  await low.evaluate(input=>input.disabled = false)
  await high.evaluate(input=>input.disabled = true)
  assert(await numbers.first().isEnabled())
  assert(await numbers.last().isDisabled())
  await low.press('Home')
  assert.equal(await low.inputValue(),'0')
  assert.equal(await high.inputValue(),locked)
}

async function navigation(page) {
  const tabs = page.locator('#C09 [role=tab]')
  await tabs.nth(1).evaluate(button=>button.setAttribute('aria-disabled','true'))
  await tabs.first().press('ArrowRight')
  assert(await focused(tabs.last()))
  assert.equal(await tabs.first().getAttribute('aria-selected'),'true')
  await tabs.last().press('Space')
  await tabs.first().press('Enter')
  assert.equal(await page.locator('#C09 [role=tabpanel]:visible').count(),1)
  assert.equal(await page.locator('#C09 [role=tabpanel]:visible').getAttribute('id'),await tabs.first().getAttribute('aria-controls'))

  const crumbs = page.locator('#C11')
  const ancestor = crumbs.locator('[data-level]').last()
  await center(crumbs)
  await ancestor.focus()
  await crumbs.locator('.vq-nav-scroll').evaluate(el => el.scrollTop = el.scrollHeight)
  await page.evaluate(() => new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  assert(await focused(ancestor))
  assert(await ancestor.isVisible())
  await ancestor.press('Enter')
  assert(await focused(crumbs.locator('[aria-haspopup]')))

  const tools = page.locator('#C12 [role=toolbar]')
  const entry = page.locator('#C12 input')
  const visible = tools.locator('button:visible')
  assert.equal(await visible.count(),3)
  await visible.first().press('Enter')
  assert.equal(await visible.count(),2)
  await visible.first().evaluate(button=>button.remove())
  assert.equal(await visible.count(),1)
  await entry.fill('临时草稿')
  await entry.press('Escape')
  assert.equal(await entry.inputValue(),'蓝色时刻')
  assert(await focused(visible.first()))
  await page.locator('#C12 .lab-reset').click()
  assert.equal(await visible.count(),3)
}

async function callouts(page) {
  const card = page.locator('#C20')
  const button = card.locator('[aria-expanded]')
  const panel = card.locator('section')
  await center(card)
  await button.click()
  await panel.waitFor()
  assert(await focused(panel.locator('button').first()))
  await button.evaluate(el => el.remove())
  await panel.waitFor({state:'hidden'})
  assert(await focused(card.locator('.lab-stage')))
  await card.locator('.lab-reset').click()
  await button.press('Enter')
  await panel.locator('[data-close]').press('Tab')
  await panel.waitFor({state:'hidden'})
  assert(!await focused(button))

  const trigger = page.locator('#C21 .lab-stage button')
  const hint = page.locator('#C21 [role=tooltip]')
  await center(trigger)
  await trigger.hover()
  await page.keyboard.press('Escape')
  await page.waitForTimeout(450)
  assert(await hint.isHidden())
  await page.mouse.move(1,1)
  await trigger.hover()
  await hint.waitFor()
  await hint.hover()
  await page.waitForTimeout(170)
  assert(await hint.isVisible())
  await page.keyboard.press('Escape')
  await hint.waitFor({state:'hidden'})
}

async function largeTable(page) {
  const table = page.locator('#C32 table')
  await center(table)
  await table.evaluate(el => {
    el.parentElement.dir = 'rtl'
    el.parentElement.style.width = '280px'
    el.style.minWidth = '540px'
    el.style.fontSize = '150%'
    const body = el.tBodies[0]
    const template = body.rows[0]
    body.replaceChildren(...Array.from({length:1000},(_,i)=>{
      const row = template.cloneNode(true)
      row.cells[0].textContent = String(i)
      row.cells[1].textContent = String(i % 10)
      return row
    }))
  })
  const sort = table.locator('thead button').nth(1)
  for (const direction of [1,-1]) {
    await sort.press('Enter')
    assert(await focused(sort))
    const ids = await table.locator('tbody th').allTextContents()
    const expected = Array.from({length:1000},(_,i)=>i).sort((a,b)=>direction*(a%10-b%10))
    assert.deepEqual(ids.map(Number),expected)
  }
  const check = await table.evaluate(el=>{
    const view = el.parentElement
    view.scrollLeft = -180
    view.scrollTop = 1000
    const first = el.tHead.rows[0].cells[0].getBoundingClientRect()
    const row = el.tBodies[0].rows[25].cells[0].getBoundingClientRect()
    const box = view.getBoundingClientRect()
    return [view.scrollLeft < 0, Math.abs(row.right-first.right)<2, Math.abs(first.right-box.right)<2,
      Math.abs(first.top-box.top)<2]
  })
  assert.deepEqual(check,[true,true,true,true])
}

export async function check(page) {
  await range(page)
  await navigation(page)
  await endRow(page)
  await callouts(page)
  await fields(page)
  await largeTable(page)
  await detachRow(page)
  await playback(page)
}

async function fields(page) {
  const card = page.locator('#C24')
  const name = card.locator('input[autocomplete=nickname]')
  const hint = card.locator('#vq-name-hint')
  assert.equal(await name.getAttribute('aria-describedby'),await hint.getAttribute('id'))
  await name.fill('   ')
  await name.press('Tab')
  assert.equal(await name.getAttribute('aria-invalid'),'true')
  assert.match(await hint.innerText(),/请填写/)
  await name.focus()
  await name.dispatchEvent('compositionstart')
  await name.evaluate(input=>{
    input.value = '林'
    input.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}))
  })
  assert.equal(await name.getAttribute('aria-invalid'),'true')
  await name.dispatchEvent('compositionend')
  assert.equal(await name.getAttribute('aria-invalid'),'false')
  await name.fill('')
  await name.blur()
  await name.evaluate(input=>{
    input.value = '自动填充'
    input.dispatchEvent(new Event('change',{bubbles:true}))
    input.readOnly = true
  })
  assert.equal(await name.getAttribute('aria-invalid'),'false')
  await name.selectText()
  assert.equal(await name.evaluate(el=>el.value.slice(el.selectionStart,el.selectionEnd)),'自动填充')
}

async function endRow(page) {
  const view = page.locator('#C18 [data-vq-reflect]')
  await center(view)
  const visible = await view.evaluate(async el=>{
    el.querySelector('table').style.fontSize = '175%'
    const row = el.querySelector('tbody').lastElementChild
    row.cells[1].textContent = '复用后的末行'
    el.scrollTop = el.scrollHeight
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)))
    const box = row.getBoundingClientRect()
    const port = el.getBoundingClientRect()
    return [el.scrollTop > 0, box.bottom <= port.bottom+1, box.top>=el.querySelector('thead').getBoundingClientRect().bottom-1]
  })
  assert.deepEqual(visible,[true,true,true])
}

async function detachRow(page) {
  const card = page.locator('#C35')
  await card.locator('.lab-example').click()
  const view = card.locator('[data-scroll]')
  await center(view)
  await view.evaluate(el=>Promise.allSettled(el.closest('.lab-stage').getAnimations().map(a=>a.finished)))
  const handle = view.locator('[data-grip]').first()
  const box = await view.boundingBox(), grip = await handle.boundingBox()
  const x = grip.x + grip.width / 2
  await page.mouse.move(x,grip.y + grip.height / 2)
  await page.mouse.down()
  try {
    await page.mouse.move(x,box.y + box.height - 4)
    await page.waitForSelector('#C35 [data-drop]')
    const stopped = await view.evaluate(async el=>{
      el.querySelector('[data-dragging]').remove()
      const frame = () => new Promise(requestAnimationFrame)
      await frame()
      const position = el.scrollTop
      await frame()
      await frame()
      return position === el.scrollTop && !el.querySelector('[data-drop]')
    })
    assert(stopped)
  } finally { await page.mouse.up() }
}

// Resolve permission prompts out of order. A rejection belongs only to the
// request which started it, even when the user switched tracks meanwhile.
async function playback(page) {
  await page.emulateMedia({reducedMotion:'reduce'})
  const results = await page.locator('#C16').evaluate(async card=>{
    const audio = card.querySelector('audio')
    const click = selector => card.querySelector(selector).click()
    const elapsed = () => card.querySelector('[data-elapsed]').textContent
    let deny
    audio.play = () => new Promise((_,reject)=>{ deny = reject })
    click('[data-play]')
    deny(new DOMException('Permission','NotAllowedError'))
    await Promise.resolve()
    const error = elapsed()
    click('[data-play]')
    const retry = elapsed()
    click('[data-next]')
    deny(new DOMException('Late','NotAllowedError'))
    await Promise.resolve()
    return [error,retry,elapsed()]
  })
  assert.deepEqual(results,['无法播放','0:00','0:00'])
  await page.setViewportSize({width:1314,height:810})
  await page.locator('.lab-nav[data-scene=music]').evaluate(el=>el.click())
  const states = await page.locator('.song-panel').evaluate(async panel=>{
    const pending = []
    window.AudioContext = class {
      state = 'suspended'
      resume() { return new Promise((_,reject)=>pending.push(reject)) }
      close() { return Promise.resolve() }
    }
    const play = panel.querySelector('[data-tool=play]')
    const state = () => play.getAttribute('aria-label')
    const reject = async () => {
      pending.shift()(new DOMException('Permission','NotAllowedError'))
      await new Promise(resolve => setTimeout(resolve,0))
      return state()
    }
    play.click()
    panel.querySelector('[data-tool=next]').click()
    const stale = await reject()
    const ignored = document.querySelector('#music-feedback').textContent
    const rejected = await reject()
    const message = document.querySelector('#music-feedback').textContent
    play.click()
    const retry = state()
    play.click()
    return [stale,ignored,rejected,message,retry,await reject()]
  })
  assert.deepEqual(states,['暂停','','播放','无法播放声音，请检查浏览器的声音权限','暂停','播放'])
}
