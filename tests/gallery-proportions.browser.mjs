import assert from 'node:assert/strict'

// Measure the actual cards, including rows filled by flex-grow. A duplicated
// table of expected spans would miss changes made by adding another demo.
async function compare(page, width) {
  await page.setViewportSize({width,height:870})
  const changes = await page.evaluate(() => {
    const read = stage => stage.getBoundingClientRect().width
    const sizes = new Map(Array.from(document.querySelectorAll('.lab-grid .lab-card'),
      card => [card.id,read(card.querySelector('.lab-stage'))]))
    const changed = []
    for (const a of document.querySelectorAll('#lab-sidebar .lab-directory a')) {
      const id = a.hash.slice(1)
      const before = sizes.get(id)
      a.click()
      const after = read(document.querySelector('#lab-example #' + id + ' .lab-stage'))
      if (!before || !after || Math.abs(before - after) > 1) changed.push({id,before,after})
      if (id === 'C37' && after >= 900) {
        const pair = document.querySelector('#C37 .lab-pair')
        const photo = pair.querySelector('.lab-pair-head')
        const files = pair.querySelector('[data-thread-body]')
        const controls = pair.querySelector('.lab-pair-gap')
        if (Math.abs(photo.offsetWidth / files.offsetWidth - 1.15) > .01 ||
            photo.offsetHeight !== pair.offsetHeight ||
            Math.abs(controls.getBoundingClientRect().bottom - pair.getBoundingClientRect().bottom) > 1) {
          throw Error('C37 must align both columns without an empty row')
        }
      }
      sizes.delete(id)
    }
    document.querySelector('#lab-sidebar [data-group="-1"]').click()
    return [...changed,...sizes.keys()]
  })
  assert.deepEqual(changes,[],width + 'px gallery and workbench must agree')
}

async function tallPreview(page) {
  await page.setViewportSize({width:320,height:568})
  await page.evaluate(() => {
    document.querySelector('.lab-directory a[href="#C72"]').click()
    const code = document.querySelector('#lab-code')
    const labels = Array.from({length:64},(_,i) => '环节' + (i+1))
    code.value = JSON.stringify({...JSON.parse(code.value),labels,notes:labels})
    code.dispatchEvent(new Event('input',{bubbles:true}))
    document.querySelector('#lab-zoom').click()
  })
  const buttons = page.locator('#lab-example .vc-guide button')
  assert.equal(await buttons.count(),64)
  const stage = await page.locator('#lab-example .lab-stage').boundingBox()
  const bar = await page.locator('#lab-backgrounds').boundingBox()
  assert(bar.y >= stage.y + stage.height,'backgrounds must follow the last step')
  for (const i of [34,35,63]) await buttons.nth(i).click()
  await page.locator('#lab-backgrounds [data-paper=plain]').click()
  assert.equal(await page.locator('#lab-workbench').getAttribute('data-paper'),'plain')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#lab-zoom').getAttribute('aria-expanded'),'false')
}

export async function check(page) {
  await page.emulateMedia({reducedMotion:'reduce'})
  for (const width of [390,1024,1360,1690]) await compare(page,width)
  await tallPreview(page)
}
