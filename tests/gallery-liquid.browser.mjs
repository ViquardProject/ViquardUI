import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

const paper = name => '#lab-backgrounds button[data-paper='+name+']'

async function visit(page,id) {
  await page.evaluate(id => { location.hash = id },id)
  await page.locator('#lab-example #'+id+' .lab-stage').waitFor()
  await selectTier(page,'L1',id+' gallery glass')
}

// Compare pixels inside the reading area, excluding all bevels and shadows.
// A PNG of a flat colour used to pass the presence checks on the detail page.
async function sample(panel) {
  return panel.evaluate(async el => {
    const value = el.style.getPropertyValue('--vq-environment')
    const image = new Image()
    image.src = value.slice(4,-1).replace(/["']/g,'')
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = canvas.height = 10
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image,0,0,10,10)
    const pixels = ctx.getImageData(2,2,6,6).data
    const channels = [0,1,2].map(c => pixels.filter((_,i) => i%4===c))
    const css = getComputedStyle(el)
    return {
      spread:Math.max(...channels.map(c => Math.max(...c)-Math.min(...c))),
      area:image.width*image.height,
      ink:el.dataset.glassInk,
      text:css.color,
      visible:css.backgroundImage.includes('data:image/png'),
      blur:css.backdropFilter || css.webkitBackdropFilter || 'none'
    }
  })
}

async function panels(page) {
  for (const [id,trigger] of [
    ['C19','.vq-menu-source'],['C25','.vq-choice-host button'],['C26','.vq-calendar-open'],
    ['C44','.vf-unit [aria-haspopup]'],['C50','[data-open]'],['C51','[data-open]'],
    ['C73','.vq-color']
  ]) {
    await visit(page,id)
    const card = page.locator('#lab-example #'+id)
    const button = card.locator('.lab-stage').locator(trigger).first()
    // 切换详情时，按钮的位置可能已稳定，整张预览仍在淡入。等新图层完成合成再触摸。
    const blocked = await button.evaluate(async el => {
      const preview = el.closest('#lab-example')
      await Promise.allSettled(preview.getAnimations().map(a => a.finished))
      el.scrollIntoView({block:'center',behavior:'instant'})
      await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)))
      const {x,y,width,height} = el.getBoundingClientRect()
      const hit = document.elementFromPoint(x + width/2,y + height/2)
      return el.contains(hit) ? '' : hit?.id || hit?.tagName || '视口外'
    })
    assert.equal(blocked,'',id+' 触摸区域被遮挡，命中 '+blocked)
    if (id === 'C44' || id === 'C51') {
      await button.focus()
      assert(await button.evaluate(el => document.activeElement === el),id+' 切换预览后无法聚焦')
    }
    await button.tap()
    const panel = card.locator('[data-vq-pane]:visible').first()
    await panel.waitFor()
    await page.waitForFunction(() => {
      const el = document.querySelector('#lab-example [data-vq-pane][style*="--vq-environment"]')
      return el && getComputedStyle(el).backgroundImage.includes('data:image/png')
    })
    const state = await sample(panel)
    assert(['white','black'].includes(state.ink),id+' missing adaptive ink')
    assert.equal(state.text,state.ink==='white' ? 'rgb(255, 255, 255)' : 'rgb(16, 17, 22)',id+' should select ink from the local paper')
    assert(state.visible && state.spread>5, id+' should carry the photograph '+JSON.stringify(state))
    assert(state.area<=16000,id+' exceeds the L1 projection budget')
    assert.equal(state.blur,'none',id+' exceeds the 3× full blur budget')
    if (id === 'C26') {
      await page.locator('#lab-solid').evaluate(el=>el.click())
      await page.waitForFunction(() => !document.querySelector('#lab-example :is([style*="--vq-environment"],[data-pane-glass],[data-glass-ink])'))
      await page.locator('#lab-solid').evaluate(el=>el.click())
      await page.waitForFunction(() => document.querySelector('#lab-example [style*="--vq-environment"]'))
    }
    await page.keyboard.press('Escape')
    await panel.waitFor({state:'hidden'})
    await page.waitForFunction(() => !document.querySelector('#lab-example :is([style*="--vq-environment"],[data-pane-glass],[data-glass-ink])'))
  }
}

async function background(page) {
  await visit(page,'C01')
  const node = page.locator('#lab-example .vq-btn').first()
  async function change(previous = '') {
    await page.waitForFunction(before => {
      const css = document.querySelector('#lab-example .vq-btn').style.getPropertyValue('--vq-ray-image')
      return css.includes('data:image/png') && css!==before
    },previous)
    return node.evaluate(n=>n.style.getPropertyValue('--vq-ray-image'))
  }
  const lake = await change()
  await page.locator(paper('coast')).click()
  const coast = await change(lake)
  await page.locator('#lab-zoom').click()
  const wide = await change(coast)
  await page.locator(paper('soft')).click()
  await change(wide)
  await page.locator(paper('plain')).click()
  await page.waitForFunction(() => !document.querySelector('#lab-example [style*="--vq-ray-image"]'))
}

export async function check(page) {
  const context = await page.context().browser().newContext({
    viewport:{width:390,height:844},hasTouch:true,deviceScaleFactor:3
  })
  try {
    const phone = await context.newPage()
    phone.setDefaultTimeout(16000)
    const errors = []
    phone.on('pageerror',error => errors.push(error.message))
    await phone.goto(page.url().split('#')[0]+'#C19')
    await phone.waitForSelector('html[data-ready=true]')
    assert.equal(await phone.locator('#lab-workbench').getAttribute('data-paper'),'plain')
    await phone.locator(paper('lake')).evaluate(el=>el.click())
    await panels(phone)
    await background(phone)
    assert.deepEqual(errors,[])
  } finally { await context.close() }
}
