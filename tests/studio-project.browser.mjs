import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'

const shots = process.argv.includes('--visual')
async function capture(page, label) {
  if (!shots) return
  mkdirSync('artifacts/studio',{recursive:true})
  const engine = page.context().browser().browserType().name()
  await page.evaluate(async () => {
    await Promise.all([...document.querySelectorAll('#pjt img')].map(el => el.decode()))
    await Promise.allSettled(document.getAnimations().map(animation => animation.finished))
  })
  await page.screenshot({path:`artifacts/studio/project-${engine}-${label}.png`})
}

async function tree(page) {
  const file = id => page.locator('#pjt [data-file="'+id+'"] .pjt-open')
  await file(1).click()
  assert(await page.locator('#pjt-tab-1[data-temporary]').isVisible())
  await file(2).click()
  assert(await page.locator('#pjt-tab-1').isHidden())
  await page.locator('#pjt-tools [data-tool=back]').click()
  assert.equal(await page.locator('#pjt-tab-1').getAttribute('aria-selected'),'true')
  await file(1).click({button:'right'})
  const menu = page.locator('#pjt-menu-1')
  await menu.waitFor({state:'visible'})
  await capture(page,'menu')
  await menu.locator('[data-value=keep]').click()
  await file(2).click()
  assert.equal(await page.locator('#pjt [role=tab]:visible').count(),3)
  await page.locator('#pjt-tab-2').press('Delete')
  assert.equal(await page.locator('#pjt [role=tab]:visible').count(),2)
  await page.locator('#pjt-tab-1').press('ArrowLeft')
  assert.equal(await page.locator('#pjt-tab-0').getAttribute('aria-selected'),'true')
  const filter = page.getByRole('searchbox',{name:'按文件名过滤'})
  await filter.fill('LAGO')
  assert.equal(await page.locator('#pjt .pjt-open:visible').count(),1)
  await filter.fill('')
}

async function editor(page) {
  const field = page.locator('#pjt textarea')
  const value = JSON.parse(await field.inputValue())
  const custom = {...value,name:'<i>青岛</i>',radius:4,accent:'#128899',notifications:false}
  await field.fill(JSON.stringify(custom))
  const sample = page.locator('.pjt-sample')
  assert.equal(await sample.locator('h2').textContent(),custom.name)
  assert.equal(await page.locator('#pjt i').count(),0)
  assert.equal(await sample.locator('input[type=color]').inputValue(),'#128899')
  assert(!(await sample.locator('[role=switch]').isChecked()))
  await page.locator('#pjt-tools [data-tool=format]').click()
  assert.equal(await field.inputValue(),JSON.stringify(custom,null,2))
  await sample.locator('[role=switch]').press('Space')
  assert.equal(JSON.parse(await field.inputValue()).notifications,true)
  await sample.locator('[type=range]').press('End')
  assert.equal(JSON.parse(await field.inputValue()).intensity,100)
  await field.fill(JSON.stringify({...value,radius:50}))
  assert.equal(await field.getAttribute('aria-invalid'),'true')
  assert(await sample.evaluate(e => e.inert))
  assert.equal(await sample.locator('h2').textContent(),custom.name)
  await field.press('Control+Enter')
  const console = page.locator('#pjt-console')
  assert.equal(await console.locator('[data-problem]').count(),1)
  await console.locator('[data-problem]').click()
  assert(await field.evaluate(e => e === document.activeElement))
  await page.locator('[data-file="0"] .pjt-open').press('Shift+F10')
  await page.locator('#pjt-menu-0 [data-value=reset]').click()
  assert.equal(await field.getAttribute('aria-invalid'),'false')
  assert.deepEqual(JSON.parse(await field.inputValue()),value)
  await page.locator('#pjt-tools [data-tool=run]').click()
  assert.equal(await console.locator('[data-problem]').count(),0)
  assert.equal(await console.locator('[data-result]').count(),5)
  await capture(page,'run')
  await page.locator('#pjt-console [data-tool=hideConsole]').click()
  assert(await page.locator('#pjt [data-tool=toggleConsole]').evaluate(el => el === document.activeElement))
}

async function interrupt(page) {
  const states = await page.evaluate(async () => {
    const root = document.querySelector('#pjt')
    const toggle = key => document.querySelector('#pjt-tools [data-tool="'+key+'"]').click()
    const keys = ['tree','preview','console']
    keys.forEach(toggle)
    await new Promise(requestAnimationFrame)
    keys.forEach(toggle)
    await new Promise(requestAnimationFrame)
    await Promise.allSettled(root.getAnimations({subtree:true}).map(item => item.finished))
    return ['#pjt-tree','#pjt-canvas','#pjt-console'].map(selector => {
      const panel = root.querySelector(selector)
      return [panel.inert,panel.clientWidth > 0 && panel.clientHeight > 0]
    })
  })
  assert.deepEqual(states,[[false,true],[false,true],[true,false]])
}

async function touch(page) {
  const browser = page.context().browser()
  if (!shots || browser.browserType().name() !== 'chromium') return
  const ctx = await browser.newContext({hasTouch:true,isMobile:true,deviceScaleFactor:2,viewport:{width:390,height:844}})
  const extra = await ctx.newPage()
  const errors = []
  extra.on('pageerror',e => errors.push(e.message))
  extra.setDefaultTimeout(4500)
  try {
    await extra.goto(new URL('../index.html?theme=dark#project',import.meta.url).href)
    await extra.locator('#pjt [data-tool=showTree]').tap()
    const item = extra.locator('#pjt [data-file="1"] .pjt-open')
    await item.scrollIntoViewIfNeeded()
    const box = await item.boundingBox()
    const cdp = await ctx.newCDPSession(extra)
    const point = { x:box.x + box.width / 2, y:box.y + box.height / 2 }
    await extra.evaluate(() => {
      window.projectInputTrace = []
      for (const type of ['pointerdown','focusin','contextmenu','pointerup','touchend','mousedown','click']) {
        document.addEventListener(type,e => {
          window.projectInputTrace.push([type,e.target.id || e.target.className])
        }, {capture:true})
      }
    })
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[point]})
    await extra.locator('#pjt-menu-1').waitFor()
    // Hold through the complete reveal and past the 850 ms synthetic-click window.
    await extra.waitForTimeout(950)
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
    await capture(extra,'long-press')
    assert(await extra.locator('#pjt-menu-1').isVisible(),await extra.evaluate(() => JSON.stringify(window.projectInputTrace)))
    await extra.locator('#pjt-menu-1 [data-value=keep]').tap()
    assert(await extra.locator('#pjt-tab-1[aria-selected=true]').isVisible())
    assert(await extra.locator('#pjt-tree').evaluate(el => el.inert))
    assert.deepEqual(errors,[])
  } finally { await ctx.close() }
}

async function compact(page) {
  await page.setViewportSize({width:390,height:844})
  // WebKit can acknowledge a resize before delivering the media query change.
  await page.locator('#pjt[data-compact]').waitFor()
  const tree = page.locator('#pjt-tree')
  const canvas = page.locator('#pjt-canvas')
  assert(await tree.evaluate(el => el.inert))
  await page.locator('#pjt [data-tool=showTree]').click()
  assert(!(await tree.evaluate(el => el.inert)))
  await capture(page,'navigator')
  const button = tree.locator('[data-file="1"] [data-tool=menu]')
  await button.click()
  await page.locator('#pjt-menu-1').waitFor({state:'visible'})
  await capture(page,'touch-menu')
  await page.keyboard.press('Escape')
  assert(await button.evaluate(el => el === document.activeElement))
  assert(!(await tree.evaluate(el => el.inert)))
  await page.locator('[data-file="2"] .pjt-open').click()
  assert(await tree.evaluate(el => el.inert))
  await page.locator('#pjt [data-tool=showPreview]').click()
  assert(!(await canvas.evaluate(el => el.inert)))
  assert.equal(await canvas.locator('h2').textContent(),'夏至')
  await capture(page,'canvas')
  await page.keyboard.press('Escape')
  assert(await canvas.evaluate(el => el.inert))
  assert(await page.locator('#pjt [data-tool=showPreview]').evaluate(el => el === document.activeElement))
  const more = page.locator('#pjt-tools [data-overflow]')
  await more.click()
  const extra = page.locator('#pjt-tools-extras')
  await extra.waitFor()
  const before = await page.locator('#pjt textarea').evaluate(el => parseFloat(getComputedStyle(el).fontSize))
  await extra.getByRole('menuitem',{name:'放大字号'}).click()
  assert(await page.locator('#pjt textarea').evaluate(el => parseFloat(getComputedStyle(el).fontSize)) > before)
  assert(await more.evaluate(el => el === document.activeElement))
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.setViewportSize({width:320,height:680})
  await page.waitForSelector('html[data-motion=reduce]')
  await page.locator('#pjt [data-tool=showTree]').click()
  assert.equal(await tree.evaluate(el => el.getAnimations().length),0)
  await page.keyboard.press('Escape')
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await capture(page,'small')
  const tab = await page.getByRole('tab',{selected:true}).boundingBox()
  assert(tab.x + tab.width <= 321)
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  await page.locator('#pjt [data-tool=showPreview]').click()
  assert(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth))
  await capture(page,'large-text')
}

async function accessibility(page) {
  if (!shots || page.context().browser().browserType().name() !== 'chromium') return
  await page.addScriptTag({path:createRequire(import.meta.url).resolve('axe-core/axe.min.js')})
  const found = await page.evaluate(async () => {
    const results = await window.axe.run('#lab-main',{runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']}})
    return results.violations.map(v => [v.id,v.nodes.slice(0,3).map(n => [n.target,n.failureSummary])])
  })
  assert.deepEqual(found, [])
}

export async function check(page) {
  if (shots) await page.setViewportSize({width:1400,height:900})
  await page.locator('#lab-sidebar [data-scene=project]').click()
  await page.locator('#pjt').waitFor()
  await capture(page,'light')
  await accessibility(page)
  await page.locator('#lab-theme').click()
  await capture(page,'dark')
  await accessibility(page)
  await tree(page)
  await editor(page)
  await interrupt(page)
  await compact(page)
  await touch(page)
}
