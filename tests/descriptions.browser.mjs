import assert from 'node:assert/strict'

// Keep the system clipboard untouched, including on permission failures.
async function clipboard(page) {
  await page.evaluate(() => {
    const original = Object.getOwnPropertyDescriptor(navigator, 'clipboard')
    window.writes = []
    Object.defineProperty(navigator,'clipboard',{configurable:true,value:{
      writeText(text) {
        window.writes.push(text)
        if (window.rejectWrite) return Promise.reject(new DOMException('Denied','NotAllowedError'))
        if (window.delayWrite) return new Promise(resolve => { window.finishWrite = resolve })
        return Promise.resolve()
      }
    }})
    window.restoreClipboard = () => {
      if (original) Object.defineProperty(navigator,'clipboard',original)
      else delete navigator.clipboard
    }
  })
}

async function settled(root) {
  await root.evaluate(async el => {
    await Promise.allSettled(el.getAnimations({subtree:true}).map(a => a.finished))
  })
}

async function checkCopy(page, root) {
  const first = root.getByRole('button',{name:'复制预约编号'})
  const status = root.getByRole('status')
  const fold = root.locator('[data-fold]')
  const extra = root.locator('[data-extra]')
  assert.equal(await extra.getAttribute('id'),await fold.getAttribute('aria-controls'))
  assert.equal(await fold.getAttribute('aria-expanded'),'false')
  assert(await extra.evaluate(el => el.inert && el.offsetHeight === 0))
  await first.press('Space')
  assert.equal(await status.textContent(),'已复制预约编号')
  assert(await first.evaluate(el => el.hasAttribute('data-copied')))
  await page.evaluate(() => { window.rejectWrite = true })
  await first.press('Enter')
  assert.match(await status.textContent(),/复制失败/)
  assert.equal(await first.getAttribute('data-copied'),null)
  await page.evaluate(() => { window.rejectWrite = false; window.delayWrite = true })
  await fold.press('Enter')
  await settled(root)
  assert.equal(await fold.getAttribute('aria-expanded'),'true')
  assert(await extra.evaluate(el => !el.inert && el.offsetHeight > 0))
  // macOS WebKit uses Option+Tab to include native buttons in the tab order.
  const webkit = page.context().browser().browserType().name() === 'webkit'
  await page.keyboard.press(webkit && process.platform === 'darwin' ? 'Alt+Tab' : 'Tab')
  const second = extra.getByRole('button',{name:'复制展馆'})
  assert(await second.evaluate(el => el === document.activeElement))
  await second.press('Enter')
  await second.press('Enter')
  assert.equal(await second.getAttribute('aria-busy'),'true')
  assert.deepEqual(await page.evaluate(() => window.writes), ['VQ-6028','VQ-6028','海岸艺术馆 · 二层'])
  await fold.evaluate(el => el.click())
  assert(await fold.evaluate(el => el === document.activeElement))
  await page.evaluate(() => { window.delayWrite = false })
  await first.press('Space')
  await page.evaluate(() => window.finishWrite())
  await settled(root)
  assert.equal(await status.textContent(),'已复制预约编号')
  assert.equal(await extra.locator('[aria-busy],[data-copied]').count(),0)
  assert(await extra.evaluate(el => el.inert && el.offsetHeight === 0))
}

async function layout(page, root) {
  const sideBySide = () => root.evaluate(el => {
    const [a,b] = el.querySelectorAll('dl:first-of-type > div')
    return Math.abs(a.getBoundingClientRect().top - b.getBoundingClientRect().top) < 1
  })
  await page.setViewportSize({width:1440,height:900})
  assert(await sideBySide())
  // Only change the host. A viewport media query would leave two columns.
  await root.evaluate(el => { el.style.width = '260px' })
  assert(!(await sideBySide()))
  await root.evaluate(el => el.style.removeProperty('width'))
  await page.locator('#lab-sidebar .lab-directory [href="#C78"]').click()
  const field = page.locator('#lab-code')
  const options = JSON.parse(await field.inputValue())
  const title = '<b>展开项</b>'
  const code = 'A'.repeat(160)
  await field.fill(JSON.stringify({...options,title,code,expanded:true}))
  assert.equal(await root.locator('h4').textContent(),title)
  assert.equal(await root.locator('h4 > *').count(),0)
  assert.equal(await root.locator('[data-fold]').getAttribute('aria-expanded'),'true')
  await page.setViewportSize({width:320,height:640})
  await page.emulateMedia({reducedMotion:'reduce'})
  await root.evaluate(el => { el.dir = 'rtl'; document.documentElement.style.fontSize = '150%' })
  assert(!(await sideBySide()))
  assert.deepEqual(await root.evaluate(el => [el,...el.querySelectorAll('dd,button,dl')].filter(
    node => node.scrollWidth > node.clientWidth + 1).map(node => node.tagName)),[])
  await root.locator('[data-fold]').press('Space')
  assert.equal(await root.locator('[data-extra]').evaluate(el => el.offsetHeight),0)
  await root.locator('[data-copy]').first().press('Enter')
  assert.equal(await page.evaluate(() => window.writes.at(-1)),code)
}

export async function check(page) {
  const root = page.locator('#C78 .vq-descriptions')
  await clipboard(page)
  try {
    await checkCopy(page,root)
    await layout(page,root)
  } finally {
    await page.evaluate(() => window.restoreClipboard())
  }
}
