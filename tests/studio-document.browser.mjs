import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { createRequire } from 'node:module'

const art = async (page, name) => {
  if (!process.argv.includes('--visual')) return
  mkdirSync('artifacts/studio',{recursive:true})
  await page.evaluate(async () => {
    await Promise.allSettled([...document.querySelectorAll('#doc-stage img[src]')].map(img => img.decode()))
    await Promise.allSettled(document.getAnimations().map(x => x.finished))
  })
  const engine = page.context().browser().browserType().name()
  await page.screenshot({path:'artifacts/studio/document-' + engine + '-' + name + '.png'})
}

const setting = (page,key) => page.locator('#doc-inspector [data-setting=' + key + ']')
const button = (page,key) => page.locator('#doc-toolbar [data-tool=' + key + ']')
const block = (page,key) => page.locator('#doc-paper [data-block=' + key + ']')
const action = (page,key) => page.locator('#doc-inspector [data-doc-action=' + key + ']')

async function controls(page) {
  await setting(page,'drop').check()
  assert(await block(page,'body').evaluate(el => el.hasAttribute('data-drop')))
  await setting(page,'drop').uncheck()
  const title = block(page,'title')
  const body = block(page,'body')
  await title.fill('海边，星期日')
  assert.equal(await setting(page,'target').inputValue(),'title')
  await body.fill('晨潮过后，海水变成浅绿色。')
  assert.equal(await setting(page,'target').inputValue(),'body')
  await setting(page,'face').selectOption('1')
  await setting(page,'size').fill('18')
  await setting(page,'line').selectOption('1.5')
  await action(page,'bold').click()
  await action(page,'center').click()
  const style = await body.evaluate(el => [el.style.fontWeight,el.style.textAlign,el.style.lineHeight,el.style.fontFamily])
  assert.deepEqual(style.slice(0,3),['700','center','1.5'])
  assert.match(style[3],/Songti/)
  assert.equal(await title.evaluate(el => el.style.textAlign),'left')
  await button(page,'undo').click()
  assert.equal(await body.evaluate(el => el.style.textAlign),'left')
  await button(page,'redo').click()
  assert.equal(await body.evaluate(el => el.style.textAlign),'center')
  await page.locator('#doc-tab-style').press('ArrowRight')
  await setting(page,'indent').fill('2')
  assert.equal(await body.evaluate(el => el.style.textIndent),'2em')
  await button(page,'page').click()
  await setting(page,'landscape').selectOption('yes')
  await setting(page,'margin').fill('12')
  assert(await page.locator('#doc-paper[data-wide]').isVisible())
  await button(page,'zoom').click()
  await page.locator('#doc-zooms [data-value="125"]').click()
  assert.equal(await page.locator('#doc-paper').evaluate(el => el.style.getPropertyValue('--doc-zoom')),'1.25')
  await button(page,'image').click()
  await page.locator('#doc-images [data-value="sun"]').click()
  assert(await page.locator('.doc-image[data-art=sun]').isVisible())
}

async function desktopChecks(page) {
  if (page.context().browser().browserType().name() !== 'chromium') return
  const toggle = button(page,'style')
  const ok = await toggle.evaluate(async trigger => {
    const next = () => new Promise(requestAnimationFrame)
    const sheet = document.querySelector('#doc-paper')
    const pane = document.querySelector('#doc-inspector')
    trigger.click()
    await next()
    await next()
    const oldX = sheet.getBoundingClientRect().x
    trigger.click()
    const nextX = sheet.getBoundingClientRect().x
    await Promise.allSettled([...pane.getAnimations(),...sheet.getAnimations()].map(a => a.finished))
    return !pane.inert && Math.abs(oldX - nextX) < 2 && !sheet.getAnimations().length
  })
  assert(ok,'The paper should resume from the current position and finish with a usable inspector')
  const require = createRequire(import.meta.url)
  await page.addScriptTag({path:require.resolve('axe-core/axe.min.js')})
  const failures = await page.evaluate(async () => {
    const result = await window.axe.run(document.querySelector('#doc-stage'),{
      runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa']},
    })
    return result.violations.map(v => [v.id,v.nodes.map(node => [node.target,node.failureSummary])])
  })
  assert.deepEqual(failures,[])
}

async function touch(page) {
  const browser = page.context().browser()
  if (browser.browserType().name() !== 'chromium' || !process.argv.includes('--visual')) return
  const context = await browser.newContext({viewport:{width:320,height:690},hasTouch:true,deviceScaleFactor:2})
  const phone = await context.newPage()
  const errors = []
  phone.on('pageerror',e => errors.push(e.message))
  phone.setDefaultTimeout(4000)
  try {
    await phone.goto(page.url())
    await phone.locator('#doc-stage').waitFor()
    await button(phone,'style').tap()
    await action(phone,'italic').tap()
    assert.equal(await block(phone,'body').evaluate(el => el.style.fontStyle),'italic')
    await noOverflow(phone)
    await art(phone,'touch')
    const body = await block(phone,'body').boundingBox()
    const panel = await phone.locator('#doc-inspector').boundingBox()
    assert(body.y >= 64 && body.y + 30 < panel.y,'Active text must appear above the open inspector')
    await phone.evaluate(() => { document.documentElement.style.fontSize = '200%' })
    await noOverflow(phone)
    await phone.locator('#doc-close').tap()
    await button(phone,'extras').tap()
    await phone.locator('#doc-toolbar-extras').getByRole('menuitem',{name:'缩放'}).tap()
    await phone.locator('#doc-zooms [data-value="150"]').tap()
    assert.equal(await phone.locator('#doc-paper').evaluate(el => el.style.getPropertyValue('--doc-zoom')),'1.5')
    assert.deepEqual(errors,[])
  } finally { await context.close() }
}

async function templates(page) {
  const modal = page.locator('#doc-chooser')
  await button(page,'templates').click()
  await modal.waitFor()
  await art(page,'templates')
  await modal.locator('[data-filter="基本"]').click()
  assert.equal(await modal.locator('[data-template]:visible').count(),3)
  const blank = modal.locator('[data-template="3"]')
  await blank.click()
  await page.keyboard.press('ArrowRight')
  assert.equal(await modal.locator('[data-template="4"]').getAttribute('aria-pressed'),'true')
  await page.keyboard.press('Escape')
  await modal.waitFor({state:'hidden'})
  assert.equal(await block(page,'title').innerText(),'海边，星期日')
  await button(page,'templates').click()
  await modal.locator('[data-template="2"]').click()
  await modal.locator('[data-create]').click()
  await page.waitForSelector('.doc-image[data-art=night]')
  assert.match(await block(page,'title').innerText(),/夜晚/)
  await button(page,'undo').click()
  assert.equal(await block(page,'title').innerText(),'海边，星期日')
  await page.locator('#lab-sidebar [data-scene=music]').click()
  await page.locator('#doc-stage').waitFor({state:'detached'})
  await page.locator('#lab-sidebar [data-scene=document]').click()
  assert.equal(await block(page,'title').innerText(),'海边，星期日')
}

async function noOverflow(page) {
  await page.locator('#lab-studio').evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)))
  const overflow = await page.evaluate(() => [
    document.documentElement,document.querySelector('.lab-toolbar'),document.querySelector('#doc-toolbar'),
    document.querySelector('.doc-inside'),document.querySelector('#doc-inspector'),
    document.querySelector('#doc-paper'),document.querySelector('#doc-chooser'),
  ].filter(node => node.scrollWidth > node.clientWidth + 2).map(el => el.id || el.className || 'html'))
  assert.deepEqual(overflow,[])
}

async function compact(page) {
  await page.setViewportSize({width:320,height:711})
  const panel = page.locator('#doc-inspector')
  await panel.waitFor({state:'hidden'})
  await button(page,'style').click()
  await panel.waitFor()
  await setting(page,'size').fill('16')
  await setting(page,'size').press('Tab')
  await noOverflow(page)
  await page.setViewportSize({width:390,height:844})
  await art(page,'phone-format')
  // The inspector and workspace can still be moving after the resize.
  // Measure both edges in one layout so they use the same scroll offset.
  const bounds = await page.locator('#doc-paper').evaluate(el => {
    const sheet = el.getBoundingClientRect()
    const body = el.querySelector('[data-block=body]').getBoundingClientRect()
    return { sheet: sheet.bottom, body: body.bottom, height: body.height }
  })
  assert(bounds.height > 0 && bounds.sheet >= bounds.body,
    'A landscape page must grow under the text ' + JSON.stringify(bounds))
  await page.locator('#doc-close').click()
  await panel.waitFor({state:'hidden'})
  await button(page,'extras').click()
  await page.locator('#doc-toolbar-extras').getByRole('menuitem',{name:'选择模板'}).click()
  const chooser = page.locator('#doc-chooser')
  await chooser.waitFor()
  await noOverflow(page)
  await art(page,'phone-templates')
  await chooser.locator('[data-template="0"]').click()
  await chooser.locator('[data-create]').click()
  await page.waitForSelector('.doc-image[data-art=coast]')
  await art(page,'phone')
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('html[data-motion=reduce]')
  await button(page,'style').click()
  assert.equal(await panel.evaluate(el => getComputedStyle(el).transitionDuration.split(',')[0]),'0s')
  await page.keyboard.press('Escape')
  assert(await panel.isHidden())
}

export async function check(page) {
  await page.locator('#lab-sidebar [data-scene=document]').click()
  await page.locator('#doc-stage').waitFor()
  await noOverflow(page)
  await art(page,'light')
  await page.locator('#lab-theme').click()
  await page.setViewportSize({width:1051,height:1093})
  await noOverflow(page)
  await art(page,'dark')
  await page.setViewportSize({width:1360,height:930})
  await desktopChecks(page)
  await controls(page)
  await templates(page)
  await compact(page)
  await touch(page)
}
