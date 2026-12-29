import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { selectTier } from './motion-setup.mjs'

const shot = async (page,name) => {
  if (!process.argv.includes('--visual')) return
  mkdirSync('artifacts/studio',{recursive:true})
  await page.evaluate(() => Promise.allSettled(document.getAnimations().map(a => a.finished)))
  const engine = page.context().browser().browserType().name()
  await page.screenshot({path:'artifacts/studio/reuse-' + engine + '-' + name + '.png'})
}

async function scene(page,name) {
  await page.locator('#lab-sidebar [data-scene=' + name + ']').click()
  const pane = page.locator('#lab-main[data-scene=' + name + '] #lab-studio')
  await pane.waitFor()
  const missing = await pane.evaluate(root => {
    const controls = root.querySelectorAll('button,input,select,textarea,summary,[role="textbox"]')
    return [...controls].filter(node => {
      if (node.matches('select,input[type=color]')) {
        const source = getComputedStyle(node)
        return source.opacity !== '0' || source.pointerEvents !== 'none' ||
          !node.nextElementSibling.matches('.vq-select,.vq-color')
      }
      return !node.closest('.vq-action,.vq-editor,.vq-scrim,.vq-field,.vq-choice,.vq-btn,.vq-step,.vq-search-field,' +
        '.vq-swatch,.vq-adjust[data-bound],.vq-tools,.vq-commands,.vq-nav-rail,.vq-select,.vq-color,.vq-choices')
    }).map(node => node.outerHTML.slice(0,125))
  })
  assert.deepEqual(missing,[],name + ' has unbound controls ' + JSON.stringify(missing))
  assert(await pane.evaluate(node => Boolean(node.closest('.vq-liquid'))))
  return pane
}

async function verifyColors(scope,expected) {
  const values = await scope.evaluate(root => {
    const fill = [...root.querySelectorAll('.vq-adjust-fill')].map(el => getComputedStyle(el).backgroundColor)
    const track = root.querySelector('.vq-adjust-switch .vq-adjust-path')
    const knob = root.querySelector('.vq-adjust-switch .vq-adjust-thumb')
    const color = getComputedStyle(track,'::after').backgroundColor
    return {fill,color,token:getComputedStyle(knob).getPropertyValue('--vq-switch-on').trim()}
  })
  assert(values.fill.length > 0)
  assert(values.fill.every(color => color === expected),JSON.stringify({values,expected}))
  assert.equal(values.color,expected)
  assert(values.token)
}

async function variants(page) {
  const pane = await scene(page,'variants')
  const studio = pane.locator('.var-studio')
  const toggle = studio.getByRole('switch')
  for (const theme of ['light','dark']) {
    if (theme === 'dark') await page.locator('#lab-theme').click()
    for (const tint of ['blue','green','orange','rose','violet']) {
      const choice = studio.locator('.vq-swatch input[value=' + tint + ']')
      await choice.check()
      await toggle.press('Space')
      assert(await toggle.isChecked())
      const color = await choice.evaluate(input => getComputedStyle(input).backgroundColor)
      await verifyColors(studio,color)
      await toggle.press('Space')
      assert(!(await toggle.isChecked()))
      const slider = studio.locator('input[type=range]').first()
      await slider.press('End')
      assert.equal(await slider.inputValue(),'200')
      await verifyColors(studio,color)
    }
  }
  await shot(page,'variants')
  await page.locator('#lab-theme').click()
}

async function music(page) {
  const pane = await scene(page,'music')
  const seek = pane.locator('.song-seek [type=range]')
  await pane.locator('.song-panel [data-tool=next]').click()
  await pane.locator('.song-panel [data-tool=play]').click()
  assert.equal(await seek.getAttribute('max'),'48')
  await seek.press('End')
  assert.equal(await seek.inputValue(),'48')
  assert.equal(await seek.getAttribute('aria-valuetext'),'0:48')
  const rail = pane.locator('.song-seek .vq-adjust-axis')
  await rail.click()
  assert(Math.abs(Number(await seek.inputValue()) - 24) < .8)
  const thumb = pane.locator('.song-seek .vq-adjust-thumb')
  // Input commits immediately, but a seek can still be crossing the
  // previous keyboard transition. Measure the new grip after it lands.
  await rail.evaluate(el => Promise.allSettled(el.getAnimations({subtree:true}).map(a => a.finished)))
  const path = await rail.locator('.vq-adjust-path').boundingBox()
  const box = await thumb.boundingBox()
  const target = path.x + path.width * Number(await seek.inputValue()) / 48
  assert(Math.abs(box.x + box.width/2 - target) < 1, 'The seek thumb must land on the committed value')
  await page.mouse.move(box.x + box.width/2,box.y + box.height/2)
  await page.mouse.down()
  await page.mouse.move(box.x + 40,box.y + box.height/2)
  assert.equal(await rail.getAttribute('data-holding'),'true')
  await page.mouse.up()
  assert(Number(await seek.inputValue()) > 24)
  await pane.locator('[data-tool=volume]').click()
  const volume = pane.locator('#music-volume')
  const level = volume.locator('input[type=range]')
  await level.press('End')
  for (const [value,percent] of [['0','0%'],['100','100%']]) {
    await volume.locator('[data-tool=mute]').click()
    assert.equal(await level.inputValue(),value)
    assert.equal(await volume.locator('.vq-adjust-fill').evaluate(el =>
      el.style.getPropertyValue('--vq-progress')),percent)
  }
  await page.keyboard.press('Escape')
}

// Change direction during the animation, before either end state has settled.
async function reverse(page,panel,trigger,closer = trigger) {
  await selectTier(page,'L1',panel)
  const state = await page.evaluate(async ([selector,key,close]) => {
    const node = document.querySelector(selector)
    const button = document.querySelector(key)
    const settle = () => Promise.allSettled(document.getAnimations().map(a => a.finished))
    await settle()
    const origin = node.getBoundingClientRect()
    document.querySelector(close).click()
    const inactive = node.inert
    // dockMotion animates the live panel and its contents together. Seek
    // the shared flight so a slow frame cannot skip over the interruption.
    const move = node.getAnimations().find(a => a.id === 'vq-morph')
    if (!move || !move.effect.getKeyframes().some(k => k.transform)) throw Error(selector + ' did not start a transform animation')
    for (const animation of node.getAnimations({subtree:true})) {
      if (!animation.id.startsWith('vq-morph')) continue
      animation.pause()
      animation.currentTime = animation.effect.getTiming().duration * .5
    }
    const before = node.getBoundingClientRect()
    if (Math.abs(before.width-origin.width) + Math.abs(before.height-origin.height) < 1)
      throw Error(selector + ' did not move before reversal')
    const reflow = document.getAnimations().some(a => a.transitionProperty?.startsWith('grid-template'))
    button.click()
    const after = node.getBoundingClientRect()
    await settle()
    const continuous = dir => Math.abs(after[dir]-before[dir]) < 1
    const restored = node.getBoundingClientRect()
    const flags = [inactive,!node.inert,button.getAttribute('aria-expanded'),!reflow && restored.width > 0,
      continuous('x') && continuous('width') && Math.abs(restored.x-origin.x) < 2,
      continuous('y') && continuous('height') && Math.abs(restored.y-origin.y) < 2]
    const positions = [origin,before,after,restored].map(r => [r.x,r.y,r.width,r.height])
    return { flags, positions, tier:document.documentElement.dataset.tier }
  },[panel,trigger,closer])
  console.log(panel,'interrupted motion',JSON.stringify(state))
  assert.deepEqual(state.flags,[true,true,'true',true,true,true],panel + ' interrupted motion ' + JSON.stringify(state))
}

async function paletteFits(panel) {
  const layout = await panel.evaluate(async node => {
    await Promise.allSettled(node.getAnimations({ subtree:true }).map(a => a.finished))
    const frame = node.getBoundingClientRect()
    const controls = [...node.querySelectorAll('input')]
    const clipped = controls.filter(input => {
      const r = input.getBoundingClientRect()
      const target = document.elementFromPoint(r.x + r.width/2,r.y + r.height/2)
      return !r.width || r.left < frame.left || r.right > frame.right || r.top < frame.top ||
        r.bottom > frame.bottom || !input.closest('label').contains(target)
    })
    const body = node.firstElementChild
    const hex = node.querySelector('input[type=text]')
    return { colors: controls.filter(c => c.type === 'radio').length, clipped:clipped.map(c => c.value),
      overflow: [body,hex].some(el => el.scrollWidth > el.clientWidth + 1) }
  })
  assert.deepEqual(layout,{ colors:12, clipped:[], overflow:false })
}

async function enlargedPalette(page,button,panel) {
  const viewport = page.viewportSize()
  const saved = await page.evaluate(() => document.documentElement.style.fontSize)
  await page.setViewportSize({width:320,height:720})
  await page.evaluate(() => { document.documentElement.style.fontSize = '200%' })
  await button.click()
  await paletteFits(panel)
  await page.keyboard.press('Escape')
  await panel.waitFor({state:'hidden'})
  await page.evaluate(value => { document.documentElement.style.fontSize = value },saved)
  await page.setViewportSize(viewport)
}

async function colorForm(panel) {
  const result = await panel.evaluate(node => {
    const group = node.closest('.vq-color-field')
    const field = group.querySelector('input[type=color]')
    const name = field.name
    const form = document.createElement('form')
    group.before(form)
    form.append(group)
    field.name = 'accent'
    const events = []
    for (const type of ['input','change']) {
      form.addEventListener(type,e => events.push(type + ' ' + e.target.type))
    }
    const trigger = group.querySelector('.vq-color')
    trigger.click()
    node.querySelector('input[value="#6250d3"]').click()
    const preset = [...new FormData(form)]
    const hex = node.querySelector('input[type=text]')
    hex.focus()
    hex.dispatchEvent(new CompositionEvent('compositionstart',{bubbles:true}))
    hex.value = '#112233'
    hex.dispatchEvent(new InputEvent('input',{bubbles:true,isComposing:true}))
    const pending = field.value
    hex.dispatchEvent(new CompositionEvent('compositionend',{bubbles:true}))
    const committed = field.value
    hex.dispatchEvent(new InputEvent('input',{bubbles:true}))
    hex.dispatchEvent(new Event('change',{bubbles:true}))
    trigger.click()
    field.disabled = true
    const disabled = [...new FormData(form)]
    field.disabled = false
    field.name = name
    form.replaceWith(group)
    return { preset, pending, committed, disabled, events }
  })
  assert.deepEqual(result,{preset:[['accent','#6250d3']], pending:'#6250d3', committed:'#112233',
    disabled:[], events:['input color','change color','input color','change color']})
}

async function documentControls(page) {
  const pane = await scene(page,'document')
  const menu = pane.locator('[aria-controls=doc-choice-face]')
  await menu.press('ArrowDown')
  await page.keyboard.press('ArrowDown')
  await page.keyboard.press('Enter')
  assert.equal(await pane.locator('[data-setting=face]').inputValue(),'1')
  assert.match(await menu.textContent(),/宋体/)
  await pane.locator('#doc-style .vq-step [data-action=up]').click()
  assert.equal(await pane.locator('[data-setting=size]').inputValue(),'13')
  await pane.locator('#doc-tab-style').press('ArrowRight')
  assert.equal(await pane.locator('#doc-tab-layout').getAttribute('aria-selected'),'true')
  const tracking = pane.locator('[name=tracking]')
  await tracking.press('ArrowUp')
  assert.equal(Number(await tracking.inputValue()),.01)
  await pane.locator('#doc-tab-style').click()
  const color = pane.locator('[aria-controls=doc-choice-color]')
  await color.click()
  const palette = pane.locator('#doc-choice-color')
  await paletteFits(palette)
  await pane.locator('#doc-choice-color input[value="#ce2251"]').check()
  assert.equal(await pane.locator('[data-setting=color]').inputValue(),'#ce2251')
  await shot(page,'document-palette')
  await page.keyboard.press('Escape')
  assert.equal(await color.getAttribute('aria-expanded'),'false')
  assert(await pane.locator('#doc-inspector').evaluate(node => !node.inert))
  await reverse(page,'#doc-inspector','#doc-toolbar [data-tool=style]')
  await page.setViewportSize({width:390,height:844})
  await pane.locator('#doc-inspector').waitFor({state:'hidden'})
  await page.locator('#doc-toolbar [data-tool=style]').click()
  await reverse(page,'#doc-inspector','#doc-toolbar [data-tool=style]')
  await enlargedPalette(page,color,palette)
  await pane.locator('#doc-close').click()
  await pane.locator('#doc-inspector').waitFor({state:'hidden'})
  assert(await page.locator('#doc-toolbar [data-tool=style]').evaluate(node => node === document.activeElement))
  await page.setViewportSize({width:1360,height:930})
}

async function project(page) {
  const pane = await scene(page,'project')
  const editor = pane.locator('textarea')
  const source = JSON.parse(await editor.inputValue())
  const sample = pane.locator('.pjt-sample')
  const trigger = sample.locator('.vq-color')
  for (const accent of ['#f9c114','#ad1267','#ffffff','#000000']) {
    await editor.fill(JSON.stringify({...source,accent}))
    const expected = await trigger.evaluate(el => getComputedStyle(el,'::before').backgroundColor)
    await verifyColors(sample,expected)
    await sample.getByRole('switch').press('Space')
    assert.equal(JSON.parse(await editor.inputValue()).notifications,false)
  }
  await trigger.click()
  const picker = pane.locator('#pjt-palette')
  await paletteFits(picker)
  const hex = picker.locator('.vq-field')
  await hex.fill('#d31')
  assert.equal(JSON.parse(await editor.inputValue()).accent,'#000000')
  await hex.fill('d3159d')
  await hex.press('Enter')
  assert.equal(JSON.parse(await editor.inputValue()).accent,'#D3159D')
  await verifyColors(sample,'rgb(211, 21, 157)')
  await picker.waitFor({state:'hidden'})
  await colorForm(picker)
  const filter = pane.getByRole('searchbox')
  await filter.fill('Noct')
  await pane.locator('.vq-search-field [data-clear]').click()
  assert.equal(await filter.inputValue(),'')
  assert(await filter.evaluate(el => el === document.activeElement))
  await reverse(page,'#pjt-tree','#pjt-tools [data-tool=tree]')
  await reverse(page,'#pjt-canvas','#pjt-tools [data-tool=preview]')
  await page.setViewportSize({width:390,height:844})
  await pane.locator('#pjt[data-compact]').waitFor()
  const open = pane.locator('[data-tool=showPreview]')
  await open.click()
  await reverse(page,'#pjt-canvas','#pjt [data-tool=showPreview]','#pjt [data-tool=hideCanvas]')
  await enlargedPalette(page,trigger,picker)
  await trigger.click()
  await shot(page,'phone-palette')
  await page.keyboard.press('Escape')
  assert(await pane.locator('#pjt-canvas').evaluate(el => !el.inert))
  await page.keyboard.press('Escape')
  assert(await pane.locator('#pjt-canvas').evaluate(el => el.inert))
  assert(await open.evaluate(el => el === document.activeElement))
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('html[data-motion=reduce]')
  await open.click()
  assert.equal(await pane.locator('#pjt-canvas').evaluate(el => el.getAnimations().length),0)
}

export async function check(page) {
  await music(page)
  await variants(page)
  await documentControls(page)
  await project(page)
}
