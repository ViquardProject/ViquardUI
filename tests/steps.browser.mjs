import assert from 'node:assert/strict'

const root = '#C76 .vq-steps'
const step = index => root + ' [data-step="' + index + '"]'
const current = root + ' [aria-current=step]'
const next = root + ' [data-step-next]'
const previous = root + ' [data-step-prev]'

async function state(page, index, unlocked) {
  const result = await page.locator(root).evaluate(view => {
    const steps = [...view.querySelectorAll('[data-step]')]
    const active = steps.find(button => button.hasAttribute('aria-current'))
    return {
      current:steps.filter(button => button.getAttribute('aria-current') === 'step').map(b => b.dataset.step),
      tabs:steps.filter(button => button.tabIndex === 0).map(b => b.dataset.step),
      states:steps.map(button => button.dataset.stepState),
      disabled:steps.map(button => button.getAttribute('aria-disabled') === 'true'),
      summary:view.querySelector('output span').textContent === active.querySelector('[data-step-label]').textContent,
      count:view.querySelector('output bdi').textContent,
      previous:view.querySelector('[data-step-prev]').getAttribute('aria-disabled'),
      next:view.querySelector('[data-step-next]').getAttribute('aria-disabled')
    }
  })
  assert.deepEqual(result,{
    current:[String(index)], tabs:[String(index)], count:(index + 1) + ' / 4', summary:true,
    states:[0,1,2,3].map(i => i === index ? 'current' : i < unlocked ? 'complete' : 'upcoming'),
    disabled:[0,1,2,3].map(i => i > unlocked),
    previous:String(index === 0), next:String(index === 3)
  })
}

async function navigate(page) {
  await state(page,1,1)
  await page.locator(step(3)).evaluate(b => b.click())
  await state(page,1,1)
  await page.locator(next).click()
  await state(page,2,2)
  await page.locator(step(0)).click()
  await state(page,0,2)
  await page.locator(previous).press('Enter')
  await state(page,0,2)
  await page.locator(step(2)).click()
  await state(page,2,2)
  await page.locator(current).focus()
  for (const [key, index] of [['Home',0],['ArrowRight',1],['End',2],['ArrowDown',2],['ArrowUp',1]]) {
    await page.keyboard.press(key)
    assert.equal(await page.evaluate(() => document.activeElement.dataset.step),String(index))
    await state(page,index,2)
  }
  await page.locator(root).evaluate(el => { el.dir = 'rtl' })
  await page.keyboard.press('ArrowLeft')
  await state(page,2,2)
  await page.keyboard.press('ArrowRight')
  await state(page,1,2)
  await page.locator(root).evaluate(el => el.removeAttribute('dir'))
  await page.locator(next).press('Space')
  await page.locator(next).press('Enter')
  await state(page,3,3)
  await page.locator(next).press('Enter')
  await state(page,3,3)
  await page.locator(previous).click()
  await state(page,2,3)
}

async function reversal(page) {
  await page.locator('#lab-sidebar [data-grade=L1]').evaluate(button => button.click())
  const path = await page.locator(root).evaluate(async view => {
    view.scrollIntoView({block:'center',behavior:'instant'})
    const active = () => view.querySelector('[aria-current=step] .vq-steps-ring')
    // navigate() ends by returning from step 3. Starting at its first frame
    // would leave no distance to travel back to 3 and no animation to sample.
    await Promise.allSettled(active().getAnimations().filter(a => a.id === 'vq-steps').map(a => a.finished))
    const point = () => {
      const {x,y} = active().getBoundingClientRect()
      return [x,y]
    }
    const sample = part => {
      const a = active().getAnimations().find(a => a.id === 'vq-steps')
      if (!a) throw new Error('Missing step indicator motion at fraction ' + part)
      a.pause()
      a.currentTime = part * a.effect.getTiming().duration
      return point()
    }
    const origin = point()
    view.querySelector('[data-step-next]').click()
    const middle = sample(.37)
    const committed = view.querySelector('[aria-current=step]').dataset.step
    view.querySelector('[data-step-prev]').click()
    const reversed = sample(0)
    return {origin,middle,reversed,committed}
  })
  assert.equal(path.committed,'3')
  assert(path.origin.some((value,i) => Math.abs(value - path.middle[i]) > 1), JSON.stringify(path))
  assert(path.reversed.every((value,i) => Math.abs(value - path.middle[i]) < 1), JSON.stringify(path))
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('html[data-motion=reduce]')
  await page.waitForFunction(() => !document.getAnimations().some(a => a.id === 'vq-steps'))
  await state(page,2,3)
  await page.locator(previous).click()
  assert.equal(await page.locator(root).evaluate(view => view.getAnimations({subtree:true}).length),0)
  await state(page,1,3)
}

async function fit(page, width, large) {
  const layout = await page.locator(root).evaluate((view, {width,large}) => {
    document.documentElement.style.fontSize = large ? '200%' : ''
    view.style.width = width + 'px'
    const rows = [...view.querySelectorAll('button[data-step]')]
    const boxes = rows.map(row => row.getBoundingClientRect())
    return {
      vertical:boxes[1].top >= boxes[0].bottom - 1,
      clipped:[view,...view.querySelectorAll('ol,button,output,.vq-steps-controls')].filter(el =>
        el.scrollWidth > el.clientWidth+1).map(el => el.className || el.tagName),
      hits:[...view.querySelectorAll('button')].every(button => {
        const box = button.getBoundingClientRect()
        return box.width >= 44 && box.height >= 44
      })
    }
  },{width,large})
  assert.equal(layout.vertical,large || width < 288,JSON.stringify({width,layout,large}))
  assert.deepEqual(layout.clipped,[],JSON.stringify({width,layout,large}))
  assert(layout.hits,JSON.stringify({width,layout,large}))
}

async function responsive(page) {
  await page.setViewportSize({width:620,height:800})
  for (const width of [376,240,160,128,340]) {
    await fit(page,width,false)
    await state(page,1,3)
  }
  await page.locator(root).evaluate(el => { el.dir = 'rtl' })
  for (const width of [320,200,128]) await fit(page,width,true)
  await page.locator(current).press('ArrowDown')
  await state(page,2,3)
  await page.evaluate(() => { document.documentElement.style.fontSize = '' })
  const detached = await page.locator(root).elementHandle()
  await page.locator('#C76 .lab-reset').click()
  await state(page,1,1)
  assert.equal(await detached.evaluate(view => {
    view.querySelector('[data-step-next]').click()
    return view.querySelector('[aria-current=step]').dataset.step
  }),'2','A reset must detach old listeners')
}

async function preview(page) {
  await page.locator('#C76 .lab-source').click()
  const code = page.locator('#lab-code')
  const labels = ['<发布>', '确认', '完成']
  await code.fill(JSON.stringify({labels,index:2}))
  assert.equal(await page.locator(step(0) + ' [data-step-label]').innerText(),labels[0])
  assert.equal(await page.locator(current).getAttribute('data-step'),'2')
  await page.locator(step(0)).click()
  assert.equal(await page.locator(root + ' output span').innerText(),labels[0])
  for (const config of [{labels,index:3},{labels,index:1.5},{labels:['单步'],index:0}]) {
    await code.fill(JSON.stringify(config))
    assert(await page.locator('#lab-error').innerText())
    assert.equal(await page.locator(current).getAttribute('data-step'),'0')
  }
  await code.fill(JSON.stringify({labels:['一个很长的步骤名称'.repeat(5), '完成'],index:0}))
  await fit(page,160,true)
}

export async function check(page) {
  await page.locator('#lab-search').fill('C76')
  await navigate(page)
  await reversal(page)
  await responsive(page)
  await preview(page)
}
