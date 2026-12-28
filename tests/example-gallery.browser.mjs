import assert from 'node:assert/strict'

const expected = ['C01','C06','C14','C15','C17','C19','C22','C23','C25',
  'C27','C28','C29','C30','C31','C33','C34','C35','C36']

async function inventory(page) {
  const cards = page.locator('.lab-card:visible')
  assert.equal(await cards.count(), 18)
  assert.deepEqual(await cards.evaluateAll(els => els.map(el => el.id)), expected)
  assert.equal(await page.locator('.lab-stage[data-example][data-private]').count(), 18)
  assert.deepEqual(await page.evaluate(() => {
    const keys = [...document.querySelectorAll('[id]')].map(el => el.id)
    return keys.filter((id,i) => id && keys.indexOf(id) !== i)
  }), [])
  assert.deepEqual(await page.evaluate(() => {
    const nodes = [...document.querySelectorAll('.lab-stage[data-example] [aria-controls]')]
    return nodes.filter(el => !document.getElementById(el.getAttribute('aria-controls'))).map(el => el.outerHTML.slice(0,120))
  }), [])
}

// Watch just the toolbar's own canvas. The real observer, scroll handler
// and frame queue remain active. Private rows don't contribute any ink.
async function background(page) {
  const measurements = await page.evaluate(async () => {
    const stage = document.querySelector('#C31 .lab-stage[data-example]')
    const list = stage.querySelector('[data-window]')
    const heading = document.querySelector('#C31 .lab-heading h3 span')
    const settle = async () => {
      for (let i=0;i<3;i++) await new Promise(requestAnimationFrame)
    }
    stage.scrollIntoView({block:'center',behavior:'instant'})
    await settle()
    const brush = document.querySelector('.lab-toolbar [data-tool-glass]')?.getContext('2d')
    if (!brush) return null
    let count=0
    const paint=brush.clearRect
    brush.clearRect=function(...args) { count++; return paint.apply(this,args) }
    const title=heading.textContent
    try {
      list.scrollTop=list.scrollHeight
      await settle()
      const scroll=count
      count=0
      const row=list.querySelector('li [data-open] span')
      row.firstChild.data='本地手记'
      row.dispatchEvent(new Event('change',{bubbles:true}))
      await settle()
      const edit=count
      count=0
      heading.textContent='公开标题'
      await settle()
      const headingChange=count
      count=0
      stage.style.minHeight=(stage.offsetHeight+80)+'px'
      await settle()
      return {scroll,edit,headingChange,geometry:count}
    } finally {
      delete brush.clearRect
      heading.textContent=title
      stage.style.removeProperty('min-height')
      list.scrollTop=0
      await settle()
    }
  })
  console.log('Toolbar redraws', measurements)
  assert(measurements, 'Missing toolbar projection')
  assert.equal(measurements.scroll,0)
  assert.equal(measurements.edit,0)
  assert(measurements.headingChange>0 && measurements.geometry>0)
}

// Sample a real row transition separately from the uninterrupted pressure run.
// UIKit reorder reference F208–221. Use the measured row height for this page.
async function landing(page) {
  const progress = await page.locator('#C35 [data-item="0"]').evaluate(async row => {
    row.scrollIntoView({block:'center',behavior:'instant'})
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    const y = row.getBoundingClientRect().top
    row.querySelector('[data-down]').click()
    const shift = row.getAnimations().find(a=>a.transitionProperty==='transform')
    if (!shift) return null
    const duration = shift.effect.getComputedTiming().duration
    shift.pause()
    await shift.ready
    const positions = [0,50,100,150,200,210].map(time=>{
      shift.currentTime = Math.min(time,duration)
      return row.getBoundingClientRect().top-y
    })
    shift.finish()
    const travel = row.getBoundingClientRect().top-y
    return positions.map(value=>value/travel)
  })
  console.log('Row landing',progress)
  assert(progress && Math.abs(progress[0])<.02)
  assert(progress[1]>.2 && progress[1]<.4)
  assert(progress[2]>.57 && progress[2]<.79)
  assert(progress[3]>.75 && progress[3]<.96)
  assert(progress.every((value,i)=>value<=1.01 && (!i || value>=progress[i-1]-.005)))
  assert(Math.abs(progress.at(-1)-1)<.01)
}

// A settled insertion gap has already moved the neighbours to their final
// screen positions. The release frame must not compensate them a second time.
async function dropNeighbours(page) {
  const list = page.locator('#C35 [data-scroll]')
  const settle = () => list.evaluate(async el=>{
    await new Promise(requestAnimationFrame)
    await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished))
    await new Promise(requestAnimationFrame)
  })
  await list.evaluate(el=>{el.scrollIntoView({block:'center',behavior:'instant'});el.scrollTop=0})
  await settle()
  const row = list.locator('li:first-child')
  const h = (await row.boundingBox()).height
  const g = await row.locator('[data-grip]').boundingBox()
  const x = g.x+g.width/2, y = g.y+g.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.mouse.move(x,y+2*h+12)
  await list.locator('[data-drop]').waitFor()
  await settle()
  await list.evaluate(el=>{
    const rows = [...el.querySelectorAll('li')].slice(0,4)
    const tops = () => rows.map(node=>node.getBoundingClientRect().top)
    const before = tops()
    window.addEventListener('pointerup',()=>{
      el.dropSample = {slot:[...rows[0].parentElement.children].indexOf(rows[0]),
        jumps:tops().map((y,i)=>y-before[i]),tier:document.documentElement.dataset.tier}
    },{once:true})
  })
  await page.mouse.up()
  const sample = await list.evaluate(el=>el.dropSample)
  console.log('Drop continuity',sample)
  assert.equal(sample.tier,'L1')
  assert.equal(sample.slot,2)
  assert(sample.jumps.every(j=>Math.abs(j)<1.5), 'released rows jumped '+sample.jumps)
  await settle()
}

// A surviving search card used to cross the reset action when returning
// from the lower rows, even though the category itself had not changed.
async function returnTargets(page) {
  const frames = await page.evaluate(() => {
    document.querySelector('#C23').scrollIntoView({block:'center',behavior:'instant'})
    const start = scrollY
    document.querySelector('[data-group="-2"]').click()
    const animations = document.getAnimations().filter(a=>a.effect?.target instanceof Element && a.effect.target.matches('.lab-card'))
    const reset = document.querySelector('#C06 .lab-reset')
    const samples = [0,60,120,175,210].map(time => {
      for (const a of animations) { a.pause(); a.currentTime=time }
      const box = reset.getBoundingClientRect()
      const x = box.x + box.width/2, y = box.y + box.height/2
      const at = document.elementFromPoint(x,y)
      return {time,x,y,hit:reset.contains(at),card:at?.closest('.lab-card')?.id}
    })
    for (const a of animations) a.finish()
    return {start,top:scrollY,samples}
  })
  assert(frames.start > frames.top, 'The gallery must return from a lower row')
  const {x,y} = frames.samples[0]
  for (const sample of frames.samples) {
    assert(sample.hit && Math.hypot(sample.x-x,sample.y-y)<1, JSON.stringify(frames))
  }
}

export async function check(page) {
  const category = page.locator('[data-group="-2"]')
  assert.equal(await page.locator('.lab-stage[data-example]').count(), 0)
  assert.equal(await page.locator('.lab-example').evaluateAll(nodes => nodes.filter(n => n.textContent === '联动').length), 6)
  await category.click()
  await inventory(page)
  await page.locator('#C06 [data-action=down]').click()
  const change = page.locator('#C23 .lab-example')
  // Complete the long auto-scroll before sending the next press, which
  // deliberately cancels if a native scroll occurs while held.
  await change.evaluate(async button => {
    button.scrollIntoView({block:'center',behavior:'instant'})
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
  })
  await change.click()
  assert.equal(await page.locator('.lab-stage[data-example]').count(), 17)
  await category.click()
  await inventory(page)
  assert.equal(await page.locator('#C06 input').inputValue(), '17', 'unchanged cards retain state')
  await page.locator('#C06 .lab-reset').click()
  assert.equal(await page.locator('#C06 input').inputValue(), '18')
  await returnTargets(page)
  await page.locator('[data-group="-1"]').click()
  assert.equal(await page.locator('.lab-card:visible').count(), 72)
  for (const query of ['变体','联动']) {
    await page.locator('#lab-search').fill(query)
    assert.equal(await page.locator('.lab-card:visible').count(), query === '联动' ? 6 : 12)
  }
  await page.goto(page.url().split('#')[0].split('?')[0] + '?example=all')
  await page.waitForSelector('html[data-ready=true]')
  await inventory(page)
  await background(page)
  await landing(page)
  await dropNeighbours(page)
  await page.setViewportSize({width:320,height:780})
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  assert.deepEqual(await page.evaluate(() => [...document.querySelectorAll('.lab-card:not([hidden])')]
    .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.id)), [])
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  assert(await page.locator('#C36 [data-frame]').evaluate(async frame => {
    const toolbar = frame.querySelector('[role=toolbar]')
    await new Promise(done=>requestAnimationFrame(()=>requestAnimationFrame(done)))
    const a = toolbar.getBoundingClientRect(), b = frame.getBoundingClientRect()
    return a.left >= b.left - 1 && a.right <= b.right + 1
  }), 'the toolbar stays inside the new board during resize')
}
