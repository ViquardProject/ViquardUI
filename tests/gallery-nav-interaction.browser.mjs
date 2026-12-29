import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

// Exercise edited cards at the exact animation start. Sampling in the
// same task as the clicks keeps the assertions independent of frame rate.
export async function check(page) {
  await selectTier(page, 'L1', 'edited navigation')
  const result = await page.evaluate(() => {
    function edit(id, patch) {
      document.querySelector('.lab-directory a[href="#' + id + '"]').click()
      const code = document.querySelector('#lab-code')
      code.value = JSON.stringify({ ...JSON.parse(code.value), ...patch })
      code.dispatchEvent(new Event('input', { bubbles: true }))
      const error = document.querySelector('#lab-error').textContent
      if (error) throw Error(id + ' ' + error)
      const stage = document.querySelector('#lab-example #' + id + ' .lab-stage')
      stage.scrollIntoView({ block: 'center', behavior: 'instant' })
      return selector => stage.querySelector(selector)
    }
    const moving = (node, name) => node?.getAnimations().some(a => a.id === name)
    const folder = edit('C14', { expandAll: true })
    folder('details button:nth-child(2)').click()
    const mark = moving(folder('.vq-nav-mark'), 'vq-mark')

    const player = edit('C16', { index: 3, position: 4 })
    const track = player('[data-track="3"]')
    const time = player('[data-elapsed]').textContent
    player('.vq-track-tabs button:nth-child(2)').click()
    const reorder = player('[data-track]') === track && moving(track, 'vq-move')

    const stack = edit('C17', { title: '旅途', firstTitle: '秋日', firstText: '再到松林。' })
    stack('nav a').click()
    const title = stack('h4')
    const detail = [title.textContent, stack('article p').textContent, moving(title, 'vq-title')]
    stack('.vq-nav-route article a').click()
    const back = title.textContent

    const hint = edit('C21', { label: '保存', tip: '保存照片', activeLabel: '已保存', activeTip: '移除照片' })
    const button = hint('button')
    const tip = hint('[role=tooltip] span')
    button.click()
    const active = [button.textContent, tip?.textContent]
    button.click()
    return { mark, time, reorder, detail, back, active, idle: [button.textContent, tip?.textContent] }
  })
  assert.deepEqual(result, {
    mark: true, time: '0:04', reorder: true, detail: ['秋日', '再到松林。', true], back: '旅途',
    active: ['已保存', '移除照片'], idle: ['保存', '保存照片'],
  })

  // A direct click can focus the button before pointerup. The hint grows
  // from that same spot and must not intercept the release.
  const button = page.locator('#C21 [aria-describedby=vq-tip]')
  await button.click()
  assert.equal(await button.getAttribute('aria-pressed'), 'true')
  await button.focus()
  const tip = page.locator('#vq-tip')
  await tip.waitFor()
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#vq-tip')).pointerEvents !== 'none')
  await page.keyboard.press('Escape')
  await tip.waitFor({ state: 'hidden' })
  await disclosure(page)
  await longDetail(page)
  await stablePreview(page)
}

async function longDetail(page) {
  await page.evaluate(() => { location.hash = 'C17' })
  const route = page.locator('#lab-example #C17 .vq-nav-route')
  const note = route.locator('nav a').first()
  const back = route.locator('article > a')
  await note.evaluate(el => { el.dataset.detail = '沿着山路，雾散后能看到整个河谷。'.repeat(20) })
  await note.click()
  await route.locator('nav').waitFor({ state: 'hidden' })
  const pinned = await route.evaluate(async el => {
    await Promise.allSettled(el.getAnimations({ subtree: true }).filter(a =>
      a.effect.getTiming().iterations === 1).map(a => a.finished))
    const body = el.querySelector('article p')
    const arrow = el.querySelector('article > a')
    const top = arrow.getBoundingClientRect().top
    body.scrollTop = 120
    const head = Math.max(arrow.getBoundingClientRect().bottom, el.querySelector('h4').getBoundingClientRect().bottom)
    return { scroll: body.scrollTop, drift: arrow.getBoundingClientRect().top - top, gap: body.getBoundingClientRect().top - head }
  })
  assert(pinned.scroll > 100 && Math.abs(pinned.drift) < .5 && pinned.gap >= 0, JSON.stringify(pinned))
  await back.click()
  await route.locator('article').waitFor({ state: 'hidden' })
  await note.click()
  assert.equal(await route.locator('article p').evaluate(el => el.scrollTop), 0)
  await back.click()
}

// Folding one directory must not recrop the picture behind the others.
async function disclosure(page) {
  await page.setViewportSize({width:390,height:844})
  await page.evaluate(()=>{ location.hash='C14' })
  const details = page.locator('#lab-example #C14 details').last()
  await details.waitFor()
  await selectTier(page,'L1','folding a directory')
  const samples = await details.evaluate(async box=>{
    const frame = box.closest('.lab-viewport')
    const title = box.querySelector('summary'), list = box.querySelector('.vq-nav-list')
    const samples = []
    function measure() {
      const css = getComputedStyle(list)
      samples.push({
        frame:frame.offsetHeight, title:title.getBoundingClientRect().top-frame.getBoundingClientRect().top,
        height:list.offsetHeight, opacity:css.opacity, transform:css.transform, shadow:css.boxShadow
      })
    }
    // The edited example above starts with both folders expanded.
    if (!box.open) box.open = true
    measure()
    for (let i=0;i<2;i++) {
      title.click()
      const [fold] = list.getAnimations()
      fold.pause()
      fold.currentTime = fold.effect.getTiming().duration * .3
      measure()
      fold.finish()
      await fold.finished
    }
    measure()
    return samples
  })
  const [open,closing,opening,final] = samples
  assert.deepEqual(final,open)
  for (const sample of [closing,opening]) {
    assert(sample.height>0 && sample.height<open.height)
    assert.equal(sample.frame,open.frame)
    assert.equal(sample.title,open.title)
    assert.deepEqual([sample.opacity,sample.transform,sample.shadow],['1','none','none'])
  }
}

// The panel changes height inside the photo. Its top, the crop and the
// editor below it stay put, including with longer copy in the live editor.
async function stablePreview(page) {
  for (const id of ['C02','C54','C60']) {
    await page.evaluate(key=>{ location.hash=key },id)
    const stage = page.locator('#lab-example #'+id+' .lab-stage')
    await stage.waitFor()
    if (id==='C60') await page.locator('#lab-code').evaluate(code=>{
      const config = JSON.parse(code.value)
      config.details[1] = config.details[1].repeat(5)
      code.value = JSON.stringify(config)
      code.dispatchEvent(new Event('input',{bubbles:true}))
    })
    const samples = await stage.evaluate(async el=>{
      const frame = el.closest('.lab-viewport')
      const read = ()=>[frame.offsetHeight,el.getBoundingClientRect().top-frame.getBoundingClientRect().top]
      const positions = [read()]
      const rows = [...el.querySelectorAll('summary')]
      for (const button of rows.length ? rows : [el.querySelector('[data-remove]')]) {
        button.click()
        await Promise.allSettled(el.getAnimations({subtree:true}).filter(a=>
          a.effect.getTiming().iterations===1).map(a=>a.finished))
        positions.push(read())
      }
      return positions
    })
    for (const point of samples) assert.deepEqual(point,samples[0],id+' should keep its photo and first row still')
  }
}
