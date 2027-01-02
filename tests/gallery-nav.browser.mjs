import assert from 'node:assert/strict'

async function palette(page) {
  const changes = await page.evaluate(() => {
    const root = document.documentElement
    const observer = new MutationObserver(() => {})
    observer.observe(root, { attributeFilter: ['data-theme','data-tier'] })
    const theme = document.getElementById('lab-theme')
    theme.click()
    theme.click()
    const records = observer.takeRecords().map(entry => entry.attributeName)
    observer.disconnect()
    return records
  })
  assert.deepEqual(changes,['data-theme','data-theme'],'A palette change must not reselect the optical tier')
}

async function stableFilter(page) {
  const changes = await page.locator('#lab-search').evaluate(field => {
    const enter = value => {
      field.value = value
      field.dispatchEvent(new Event('input',{ bubbles:true }))
    }
    enter('vqzzzz')
    const empty = !document.querySelector('.lab-card:not([hidden])')
    const observer = new MutationObserver(() => {})
    for (const el of document.querySelectorAll('.lab-card,.lab-section,.lab-nav[data-group]')) {
      observer.observe(el,{attributeFilter:['hidden','aria-pressed']})
    }
    enter('vqzzzzx')
    const count = observer.takeRecords().length
    observer.disconnect()
    enter('')
    return { empty, count }
  })
  assert.deepEqual(changes,{empty:true,count:0},'Unchanged search results should not rewrite cards or navigation')
}

async function rankedSearch(page) {
  const input = page.locator('#lab-search')
  const active = page.locator('#lab-matches [aria-selected=true]')
  const visible = () => page.locator('.lab-card:visible').evaluateAll(cards => cards.map(node => node.id))
  await page.locator('#lab-theme').press('/')
  assert(await input.evaluate(field => field === document.activeElement))
  for (const query of ['Ｃ０４', 'C 4', '4', '#c-04', 'c4', ' 音量　SLIDER ', '拖动 / 滑块']) {
    await input.fill(query)
    assert.deepEqual(await visible(), ['C04'], query)
    assert.equal(await input.getAttribute('aria-expanded'), 'true')
    assert.equal(await input.getAttribute('aria-activedescendant'), await active.getAttribute('id'))
  }
  for (const [query, id] of [['file-drop','C27'], ['TimeWheel','C42'], ['input 表单与输入','C24']]) {
    await input.fill(query)
    assert.deepEqual(await visible(), [id], query)
  }
  await input.fill('操作与调节')
  assert.deepEqual(await visible(), ['C01','C03','C04','C08','C02','C05','C06','C07'])
  await input.fill('toolbar')
  assert.equal(await active.getAttribute('id'), 'lab-result-C12')
  assert.equal(await page.locator('#lab-results a').count(),4)
  await input.press('ArrowUp')
  assert.equal(await active.getAttribute('id'), await page.locator('#lab-matches [role=option]').last().getAttribute('id'))
  await input.press('ArrowDown')
  assert.equal(await active.getAttribute('id'), 'lab-result-C12')
  await input.press('Escape')
  assert.equal(await page.evaluate(() => document.activeElement.id),'lab-theme')
  assert.equal(await input.getAttribute('aria-expanded'),'false')
  assert.equal(await input.getAttribute('aria-activedescendant'),null)
  assert.equal((await visible()).length, 78)
  await input.fill('toolbar')
  await input.press('Enter')
  await page.locator('#lab-example #C12').waitFor()
  assert.equal(await input.inputValue(),'')
  await input.fill('按钮')
  await input.press('ArrowDown')
  assert.equal(await active.getAttribute('id'),'lab-result-C57')
  assert(await input.evaluate(field => field === document.activeElement))
  await input.press('Enter')
  await page.locator('#lab-example #C57').waitFor()
  await input.fill('音乐')
  assert.equal(await active.getAttribute('href'),'#music')
  await input.fill('project 工具栏')
  await input.press('Enter')
  await page.locator('#pjt').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement.id),'lab-studio')
  assert.equal(await input.getAttribute('aria-expanded'),'false')
  assert.equal(await input.getAttribute('aria-activedescendant'),null)
  await page.locator('#lab-sidebar [data-group="-1"]').click()
}

async function composeSearch(page) {
  const input = page.locator('#lab-search')
  await input.fill('C04')
  const state = await input.evaluate(field => {
    const results = document.querySelector('#lab-matches')
    const original = results.firstElementChild
    field.dispatchEvent(new CompositionEvent('compositionstart'))
    field.value = 'sousuo'
    field.dispatchEvent(new InputEvent('input', {bubbles:true, isComposing:true}))
    const keys = ['ArrowDown','Enter','Escape'].map(key =>
      field.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles:true, cancelable:true })))
    const intact = results.firstElementChild === original && !document.querySelector('#C04').hidden
    field.value = '搜索'
    field.dispatchEvent(new CompositionEvent('compositionend'))
    const committed = results.firstElementChild
    field.dispatchEvent(new InputEvent('input', {bubbles:true}))
    return { intact, keys, id:committed?.id, stable:committed === results.firstElementChild,
      focus:document.activeElement === field }
  })
  assert.deepEqual(state,{intact:true, keys:[true,true,true], id:'lab-result-C15', stable:true, focus:true})
  await input.fill('联动 Search suggestions')
  assert.equal(await page.locator('.lab-card:visible').getAttribute('id'), 'C15')
  assert.equal(await page.locator('#C15 .lab-stage[data-example]').count(),0)
  await page.locator('#lab-result-C15').click()
  await page.locator('#C15 .lab-stage[data-example]').waitFor()
  assert.equal(await page.evaluate(() => document.activeElement.id),'C15')
  await page.locator('#C15 .lab-example').click()
  await input.fill('C99')
  await input.press('Enter')
  assert.equal(await input.getAttribute('aria-activedescendant'),null)
  assert.equal(await input.getAttribute('aria-expanded'),'false')
  assert(await page.locator('#lab-empty').isVisible())
  await page.locator('#lab-clear').click()
  assert(await input.evaluate(field => field === document.activeElement))
  await input.press('Escape')
}

async function tint(page) {
  const materials = () => page.evaluate(() =>
    ['.lab-side-panel', '.lab-display', '#C13 [data-dock]'].map(selector => {
      const css = getComputedStyle(document.querySelector(selector))
      return [css.backgroundColor,css.backdropFilter,css.boxShadow].join(' ')
    }))
  await page.locator('#lab-options').click()
  const control = page.locator('#lab-tint')
  await control.press('Home')
  await page.waitForFunction(() => document.getElementById('lab-tint-value').textContent === '0%')
  const clear = await materials()
  await control.press('End')
  await page.waitForFunction(() => document.getElementById('lab-tint-value').textContent === '100%')
  const tinted = await materials()
  assert(tinted.every((value, index) => value !== clear[index]), 'Toolbar and both sidebars should respond to glass tint')
  await page.locator('#lab-system').click()
  await page.keyboard.press('Escape')
}

async function directory(page) {
  const sidebar = page.locator('#lab-sidebar')
  assert(await sidebar.evaluate(el => {
    const edge = el.firstElementChild.getBoundingClientRect()
    const first = document.querySelector('.lab-card').getBoundingClientRect()
    const icon = el.querySelector('.lab-nav[aria-pressed=false] svg')
    const brand = el.querySelector('.lab-brand svg')
    return edge.top === 0 && edge.left === 0 && edge.bottom === innerHeight && first.left > edge.right &&
      getComputedStyle(icon).color === getComputedStyle(brand).color
  }), 'The leading column should touch the window edges while keeping the content clear')
  assert.equal(await page.locator('#lab-tiers').evaluate(el =>
    getComputedStyle(el, '::before').transitionDuration), '0s', 'No grade movement during startup')
  const all = await page.locator('.lab-card').evaluateAll(cards => cards.map(card => '#' + card.id))
  const links = await sidebar.locator('.lab-directory a').evaluateAll(items => items.map(a => a.hash))
  assert.deepEqual(links, all, 'The directory must follow the visible gallery order')
  await sidebar.locator('[data-group="1"]').click()
  assert.equal(await page.locator('.lab-card:visible').count(), 11)
  const folder = sidebar.locator('[aria-controls="lab-directory-0"]')
  assert.equal(await folder.getAttribute('aria-expanded'), 'true')
  await folder.click()
  assert.equal(await folder.getAttribute('aria-expanded'), 'false')
  await folder.click()
  assert.equal(await folder.getAttribute('aria-expanded'), 'true')
  assert.equal(await page.locator('.lab-card:visible').count(), 11)
  const slider = sidebar.locator('a[href="#C04"]')
  await slider.focus()
  await slider.press('Escape')
  await slider.waitFor({ state: 'hidden' })
  assert(await folder.evaluate(el => el === document.activeElement))
  await folder.click()
  await slider.click()
  await page.waitForURL(/#C04$/)
  await page.waitForSelector('a[href="#C04"][aria-current="location"]')
  assert(await page.locator('#C04').isVisible())
  const heading = await page.locator('#C04 h3').boundingBox()
  const header = await page.locator('.lab-toolbar').boundingBox()
  assert(heading.y >= header.y + header.height, 'Sticky tools must not obscure the anchor')
}

async function compact(page) {
  await page.locator('#lab-sidebar [data-grade=L1]').click()
  await page.setViewportSize({ width: 390, height: 775 })
  await page.locator('#lab-sidebar[inert]').waitFor({state:'attached'})
  await searchMotion(page)
  const open = page.locator('#lab-open')
  const drawer = page.locator('#lab-sidebar')
  await open.click()
  assert.equal(await drawer.getAttribute('aria-modal'), 'true')
  assert(await page.locator('#lab-main').evaluate(el => el.inert))
  await page.keyboard.press('Shift+Tab')
  assert(await drawer.locator('[data-grade=L2]').evaluate(el => el === document.activeElement))
  await page.keyboard.press('Escape')
  assert(await drawer.isHidden())
  assert(await open.evaluate(el => el === document.activeElement))
  await searchRow(page)
  await page.locator('#lab-theme').click()
  await page.locator('#lab-options').click()
  await page.locator('#lab-settings').waitFor()
  await page.keyboard.press('Escape')
  await open.click()
  const portrait = page.viewportSize()
  await page.setViewportSize({ width:568, height:320 })
  // Rotate during entry, then measure the actual controls, not the scaled
  // opening frame anchored to the portrait toolbar.
  await page.locator('#lab-sidebar.open:not([data-morph])').waitFor()
  for (const grade of ['L0', 'L1', 'L2']) {
    assert(await drawer.evaluate(side => {
      const nav = side.querySelector('nav')
      const quality = side.querySelector('#lab-tiers').getBoundingClientRect()
      const state = side.querySelector('#lab-state').getBoundingClientRect()
      return nav.clientHeight >= 88 && nav.scrollHeight > nav.clientHeight &&
        state.width > 44 && state.height > 10 && state.bottom <= quality.top &&
        quality.bottom <= innerHeight && nav.getBoundingClientRect().bottom <= state.top
    }), 'Landscape drawer must expose renderer status and tiers above the fold')
    await drawer.locator('[data-grade=' + grade + ']').click()
    assert(await page.evaluate(() => document.querySelector('#lab-tiers [aria-pressed=true]').dataset.grade ===
      document.documentElement.dataset.tier))
  }
  await page.setViewportSize(portrait)
  assert.equal(await drawer.locator('[aria-controls="lab-directory-1"]').getAttribute('aria-expanded'), 'true')
  await drawer.locator('a[href="#C11"]').click()
  await page.waitForURL(/#C11$/)
  assert(await drawer.isHidden())
  assert(await page.locator('#C11').evaluate(el => el === document.activeElement))
}

async function searchMotion(page) {
  const reversal = await page.locator('#lab-search').evaluate(field => {
    const rim = document.querySelector('.lab-search-rim')
    const read = position => {
      const animation = rim.getAnimations().find(a => a.id === 'vq-search-rim')
      animation.pause()
      animation.currentTime = position * animation.effect.getTiming().duration
      const box = rim.getBoundingClientRect()
      return [box.x,box.width]
    }
    const start = rim.getBoundingClientRect().width
    field.focus()
    const final = field.parentElement.getBoundingClientRect().width
    const middle = read(.37)
    field.blur()
    const reverse = read(0)
    for (const animation of document.querySelector('.lab-toolbar').getAnimations({subtree:true})) animation.finish()
    return { start, final, middle, reverse }
  })
  assert(reversal.start < reversal.middle[1] && reversal.middle[1] < reversal.final, JSON.stringify(reversal))
  assert(reversal.reverse.every((n,i) => Math.abs(n-reversal.middle[i]) < 1), JSON.stringify(reversal))
}

async function searchRow(page) {
  const input = page.locator('#lab-search')
  const cancel = page.locator('#lab-cancel-search')
  await input.click()
  assert.equal(await cancel.innerText(), '取消')
  assert.equal(await cancel.evaluate(el => getComputedStyle(el).backgroundColor), 'rgba(0, 0, 0, 0)')
  assert((await page.locator('#lab-title').boundingBox()).width <= 1)
  await input.fill('C11')
  assert.equal(await page.locator('.lab-card:visible').count(), 1)
  const field = await page.locator('.lab-search').boundingBox(), exit = await cancel.boundingBox()
  assert(exit.width >= 44 && exit.height >= 44)
  assert(field.x + field.width <= exit.x || exit.x + exit.width <= field.x)
  assert(await page.locator('.lab-toolbar').evaluate(el => el.scrollWidth <= el.clientWidth+1))
  await page.locator('#lab-erase').click()
  assert.equal(await input.inputValue(), '')
  assert(await input.evaluate(el => el === document.activeElement))
  await input.fill('C11')
  await cancel.click()
  assert.equal(await page.locator('.lab-card:visible').count(), 78)
  assert((await page.locator('#lab-title').boundingBox()).width > 1)
}

async function largeText(page) {
  await page.setViewportSize({ width: 320, height: 550 })
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.evaluate(() => {
    document.documentElement.dir = 'rtl'
    document.documentElement.style.fontSize = '200%'
  })
  await page.locator('#lab-open').click()
  assert.equal(await page.locator('[aria-controls="lab-directory-5"]').getAttribute('aria-expanded'), 'true')
  await page.locator('#lab-sidebar a[href="#C36"]').scrollIntoViewIfNeeded()
  assert.deepEqual(await page.evaluate(() => {
    const nodes = document.querySelectorAll('.lab-side-panel, #lab-sidebar nav, #lab-tiers, .lab-toolbar')
    return Array.from(nodes).filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.id || el.className)
  }), [])
  await page.locator('#lab-sidebar a[href="#C36"]').click()
  await page.waitForURL(/#C36$/)
  assert(await page.locator('#lab-sidebar').isHidden())
  assert(await page.locator('#lab-main').evaluate(el => !el.inert))
  const heading = await page.locator('#C36 h3').boundingBox()
  const header = await page.locator('.lab-toolbar').boundingBox()
  assert(heading.y >= header.y + header.height, 'Wrapped title must clear the target heading')
  await searchRow(page)
  const input = page.locator('#lab-search')
  await input.fill('toolbar')
  assert.equal(await page.locator('.lab-search-rim').evaluate(rim => rim.getAnimations().length),0)
  await input.press('ArrowUp')
  const selected = await input.getAttribute('aria-activedescendant')
  for (const width of [320,760,280]) {
    await page.setViewportSize({width,height:420})
    assert(await input.evaluate((field, selected) => {
      const list = document.querySelector('#lab-matches')
      const row = document.getElementById(selected)
      return document.activeElement === field && row.getAttribute('aria-selected') === 'true' &&
        field.getBoundingClientRect().width >= 64 && list.scrollWidth <= list.clientWidth + 1 &&
        [...list.children].every(el => el.scrollWidth <= el.clientWidth + 1 && el.offsetHeight >= 44)
    },selected), 'The active option and touch targets must survive reflow at ' + width + 'px')
  }
  // Repeat keyboard open/close at the same width. A stale height query
  // can otherwise leave only 55px for a multi-line result after rotation.
  for (const height of [220,420,220]) {
    await page.setViewportSize({width:280,height})
    await searchBounds(page,input,height)
  }
  await page.locator('#lab-result-C12').click()
  await page.locator('#lab-example #C12').waitFor()
  const title = await page.locator('#lab-title').boundingBox()
  assert(title.width >= 200 && title.height < 90,'Do not squeeze a large title between four buttons')
}

async function searchBounds(page,input,height) {
  await page.waitForFunction(height => {
    if (innerHeight !== height) return false
    const list = document.getElementById('lab-matches').getBoundingClientRect()
    const row = document.querySelector('#lab-matches [aria-selected=true]').getBoundingClientRect()
    const summary = document.querySelector('.lab-search-summary').getBoundingClientRect()
    if (height === 420) return summary.height > 1 && list.top >= summary.bottom - 1
    return list.height >= 88 && list.bottom <= innerHeight + 1 && row.top >= list.top - 1 && row.top < list.bottom
  },height).catch(async error => {
    console.error('Short viewport search geometry', await input.evaluate(field => {
      const list = document.getElementById('lab-matches')
      const row = document.getElementById(field.getAttribute('aria-activedescendant'))
      return [innerHeight, list.scrollTop, ...[field,list,row].map(el => {
        const {top,height,bottom} = el.getBoundingClientRect()
        return [top,height,bottom]
      })]
    }))
    throw error
  })
}

// Scrolling from the directory or tabbing must not leave a fixed panel
// trapped inside a paint-containing offscreen section.
async function distantSection(page) {
  const section = page.locator('.lab-section').last()
  const first = page.locator('.lab-section').first()
  const scroll = async node => {
    await node.evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}))
    await page.waitForFunction(el=>!el.hasAttribute('data-distant') &&
      el.getBoundingClientRect().top < innerHeight,await node.elementHandle())
  }
  const measure = () => page.evaluate(()=>({
    height: document.documentElement.scrollHeight,
    sections: Array.from(document.querySelectorAll('.lab-section'), el => el.getBoundingClientRect().height)
  }))
  const before = await measure()
  // Offscreen text and hit targets must remain live outside a captured drag.
  const distant = page.locator('.lab-section[data-distant]')
  const moving = page.locator('.lab-stage[data-lab-drag]')
  assert.equal(await moving.count(),0)
  assert.equal(await distant.count(),0)
  const slot = page.locator('#C08 .vq-adjust-slot').nth(1)
  await slot.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  const target = page.locator('#C08 .vq-adjust-slot').first()
  const destination = await target.boundingBox()
  const box = await slot.boundingBox()
  const x = box.x + box.width / 2, y = box.y + box.height / 2
  await page.mouse.move(x,y)
  await page.mouse.down()
  try {
    await page.mouse.move(x+14,y,{steps:4})
    assert.equal(await slot.evaluate(el=>el.closest('[data-distant]')===null),true)
    await page.waitForSelector('#C08 .lab-stage[data-lab-drag]')
    assert.equal(await moving.count(),1)
    const held = await measure()
    assert.ok(Math.abs(held.height-before.height)<=1,
      'Dragging changed the scroll range ' + JSON.stringify({before,held}))
    held.sections.forEach((height,i)=>assert.ok(Math.abs(height-before.sections[i])<=1,
      'Dragging resized section ' + i + ' from ' + before.sections[i] + ' to ' + height))
    // Moving focus to the new radio can synchronously unlock every skipped
    // section. Check the layout at focus dispatch, before pointerup bubbles.
    await target.evaluate(el=>el.querySelector('input').addEventListener('focus',()=>{
      el.distantAtFocus = document.querySelectorAll('.lab-section[data-distant]').length
    },{once:true}))
    await page.mouse.move(destination.x+destination.width/2,y,{steps:3})
  } finally { await page.mouse.up() }
  assert.equal(await target.evaluate(el=>el.distantAtFocus),0)
  assert.equal(await moving.count(),0)
  assert(await target.locator('input').isChecked())
  assert.equal(await distant.count(),0)
  assert.equal(await page.locator('.lab-section[style*="--lab-distant-size"]').count(),0)
  assert.equal((await page.locator('#C32 [aria-sort]').innerText()).trim(),'修改')
  await scroll(section)
  assert.equal(await section.evaluate(el=>getComputedStyle(el).contentVisibility ?? 'visible'),'visible')
  await scroll(first)
  assert.ok(Math.abs((await measure()).height-before.height)<=1,'Returning to the first section changed the page height')
  assert.equal(await page.locator('.lab-card:visible').count(),78)
  await page.evaluate(()=>scrollTo({top:0,behavior:'instant'}))
}

export async function check(page) {
  await distantSection(page)
  await palette(page)
  await stableFilter(page)
  await rankedSearch(page)
  await composeSearch(page)
  await tint(page)
  await directory(page)
  await compact(page)
  await largeText(page)
}
