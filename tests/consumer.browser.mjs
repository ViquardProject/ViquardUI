import assert from 'node:assert/strict'

async function controls(page, name) {
  await page.goto(new URL('../dist/'+name+'.html',import.meta.url).href)
  const feedback = await page.evaluate(() => {
    const panel = document.querySelector('#p2')
    document.querySelector('#second').click()
    const fade = panel.getAnimations().find(a=>a.animationName === 'vq-panel-enter')
    const visible = !panel.hidden && document.querySelector('#p1').hidden
    const duration = fade?.effect.getTiming().duration
    document.documentElement.dataset.motion = 'reduce'
    const stopped = !panel.getAnimations().length && getComputedStyle(panel).opacity === '1'
    document.querySelector('#first').click()
    document.documentElement.dataset.motion = 'full'
    document.documentElement.dataset.tier = 'L1'
    return { visible, duration, stopped }
  })
  assert.deepEqual(feedback,{visible:true,duration:100,stopped:true})
  const first = page.locator('#first')
  await first.press('ArrowRight')
  await page.keyboard.press('Enter')
  assert(await page.locator('#p2').isVisible())
  const a = await first.boundingBox(), b = await page.locator('#second').boundingBox()
  await page.mouse.move(b.x+b.width/2, b.y+b.height/2)
  await page.mouse.down()
  await page.mouse.move(a.x+a.width/2,a.y+a.height/2,{ steps:4 })
  await page.mouse.up()
  assert(await page.locator('#p1').isVisible())
  assert.equal(await page.locator('[data-vq-liquid]').count(), Number(name === 'enhanced'))
  assert.equal(await page.locator('canvas').count(),0)
}

async function installedForm(page) {
  await page.emulateMedia({ colorScheme:'dark' })
  await page.goto(new URL('../dist/form.html',import.meta.url).href)
  const root=page.locator('html')
  const accent=()=>root.evaluate(el=>el.style.getPropertyValue('--vq-accent'))
  assert.equal(await root.getAttribute('data-theme'),'dark')
  assert.equal(await accent(),'#aabbcc')
  await page.emulateMedia({ colorScheme:'light' })
  await page.waitForSelector('html[data-theme=light]')
  assert.equal(await accent(),'#334455')
  const input=page.locator('form input'), digits=page.locator('.vf-code span b')
  await input.fill('1234')
  assert.equal(await digits.count(),4)
  await page.locator('form').evaluate(el=>el.addEventListener('reset',e=>e.preventDefault(),{once:true}))
  const reset=page.locator('button[type=reset]')
  await reset.click()
  assert.equal(await input.inputValue(),'1234')
  assert.equal(await digits.count(),4)
  await reset.click()
  await page.waitForSelector('.vf-code span b',{state:'detached'})
  assert.equal(await input.inputValue(),'')
  await page.locator('#dispose').click()
  await page.emulateMedia({ colorScheme:'dark' })
  assert.equal(await root.getAttribute('data-theme'),'light')
  assert.equal(await accent(),'')
}

export async function check(page) {
  await page.addInitScript(() => {
    const create = HTMLCanvasElement.prototype.getContext
    HTMLCanvasElement.prototype.getContext = function (kind,...args) {
      if (kind === 'webgl2') {
        const state = document.documentElement.dataset
        state.contexts = String(Number(state.contexts || 0)+1)
      }
      return create.call(this,kind,...args)
    }
  })
  for (const name of ['base','enhanced']) {
    await controls(page,name)
    assert.equal(await page.locator('html').getAttribute('data-contexts'),null)
  }
  await page.addScriptTag({url:new URL('../dist/optics.js',import.meta.url).href})
  const root = page.locator('html')
  assert.equal(await root.getAttribute('data-contexts'),'1')
  const input = page.locator('input[type=range]')
  const rail = await page.locator('[data-adjust=slider] .vq-adjust-path').boundingBox()
  const move = fraction => page.mouse.move(rail.x+rail.width*fraction,rail.y+rail.height/2)
  await move(.25)
  await page.mouse.down()
  await move(.53)
  const canvas = page.locator('.vq-adjust-thumb > canvas')
  await canvas.waitFor()
  assert.equal(await page.locator('canvas').count(),1)
  // Wait for the pointer move to commit before testing whether context loss
  // changes the value. The canvas can already be present on pointerdown.
  await page.waitForFunction(() => Number(document.querySelector('input[type=range]').value) === 53)
  const old = Number(await input.inputValue())
  const loss = await canvas.evaluate(el => {
    const ext = el.getContext('webgl2').getExtension('WEBGL_lose_context')
    if (ext) ext.loseContext()
    else el.dispatchEvent(new Event('webglcontextlost'))
    return !!ext
  })
  console.log('Installed L2 context loss', loss ? 'WEBGL_lose_context' : 'synthetic')
  await page.waitForSelector('html[data-tier=L1]')
  await canvas.waitFor({state:'detached'})
  assert.equal(Number(await input.inputValue()),old)
  await move(.8)
  await page.mouse.up()
  assert(Number(await input.inputValue()) > old+15)
  await installedForm(page)
}
