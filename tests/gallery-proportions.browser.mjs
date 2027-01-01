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
    const search = document.querySelector('#lab-search')
    function filter(value) {
      search.value = value
      search.dispatchEvent(new Event('input',{bubbles:true}))
    }
    for (const [id,before] of sizes) {
      filter(id)
      const filtered = read(document.querySelector('#' + id + ' .lab-stage'))
      if (Math.abs(before - filtered) > 1) changed.push({id,before,filtered})
    }
    filter('')
    for (const a of document.querySelectorAll('#lab-sidebar .lab-directory a')) {
      const id = a.hash.slice(1)
      const before = sizes.get(id)
      a.click()
      const stage = document.querySelector('#lab-example #' + id + ' .lab-stage')
      if (!stage || location.hash !== a.hash) throw Error('Workbench did not open ' + id)
      const after = read(stage)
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

async function expandedHints(page) {
  const hint = page.locator('.vq-quick-hint')
  await page.locator('#lab-rail').hover()
  await hint.waitFor()
  assert.equal(await hint.innerText(),'收起画廊侧栏')
  await page.keyboard.press('Escape')
  await page.locator('#lab-search').fill('C71')
  const stage = page.locator('#C71 .lab-stage')
  const before = await stage.boundingBox()
  await page.locator('#C71 .lab-source').click()
  await page.locator('#lab-example #C71').waitFor()
  assert(Math.abs(before.width - (await stage.boundingBox()).width) <= 1)
  const zoom = page.locator('#lab-zoom')
  await zoom.click()
  await page.mouse.move(10,10)
  await zoom.hover()
  await hint.waitFor()
  assert.equal(await hint.innerText(),'退出放大预览')
  await zoom.click()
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
  await page.setViewportSize({width:568,height:280})
  await page.locator('#lab-backgrounds [data-paper=plain]').click()
  const exit = page.locator('#lab-zoom')
  const target = await exit.boundingBox()
  assert(target.height >= 44 && target.width >= 44 && target.y >= 0 && target.y + target.height <= 280)
  assert(await exit.evaluate(el => {
    const box = el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(box.x + 22,box.y + 22))
  }), 'The exit must remain available at the bottom of a tall landscape preview')
  // WebKit scrolls the clicked option into place asynchronously after a
  // rotation. Require all four targets to be fully reachable together.
  await page.waitForFunction(() => {
    const items = document.querySelectorAll('#lab-backgrounds button')
    return items.length === 4 && [...items].every(el => {
      const b = el.getBoundingClientRect()
      return b.width >= 44 && b.height >= 44 && [-21,0,21].every(dx => [-21,0,21].every(dy =>
        el.contains(document.elementFromPoint(b.x + b.width/2 + dx,b.y + b.height/2 + dy))))
    })
  }).catch(async error => {
    console.error('Landscape background hit targets', await page.locator('#lab-backgrounds button').evaluateAll(items =>
      items.map(el => {
        const {x,y,width,height} = el.getBoundingClientRect()
        const hit = document.elementFromPoint(x+1,y+22)
        return [x,y,width,height,hit?.id || hit?.className || hit?.tagName]
      })))
    throw error
  })
  assert.equal(await page.locator('#lab-workbench').getAttribute('data-paper'),'plain')
  await page.keyboard.press('Escape')
  assert.equal(await page.locator('#lab-zoom').getAttribute('aria-expanded'),'false')
}

// Measure the controls themselves. Scaling the entire stage changes the
// visible hit boxes and leaves the projected lens at its old coordinates.
async function density(page,width) {
  const sizes=await page.evaluate(()=>{
    const el=s=>document.querySelector(s)
    const h=s=>el(s).getBoundingClientRect().height
    return {
      desktop:matchMedia('(pointer:fine) and (not (any-pointer:coarse))').matches,
      rail:el('#lab-sidebar').getBoundingClientRect().width,
      nav:h('#lab-sidebar .lab-directory a'),toolbar:h('.lab-toolbar'),
      action:h('#C01 .vq-primary'),heart:h('#C01 .vq-nav-icon'),
      overflow:document.documentElement.scrollWidth>innerWidth
    }
  })
  const detail=width+'px '+JSON.stringify(sizes)
  assert(!sizes.overflow,detail)
  if(width<=650){
    assert(sizes.nav>=44 && sizes.action>=44 && sizes.heart>=44,detail)
    assert(sizes.rail<width*.85 && sizes.rail<=268,detail)
  }else if(sizes.desktop && width>=901){
    assert(sizes.rail<=Math.max(192,width*.16) && sizes.rail>=180,detail)
    assert(sizes.nav>=28 && sizes.nav<=33 && sizes.toolbar<=64,detail)
    assert(sizes.action>=32 && sizes.action<=36 && sizes.action===sizes.heart,detail)
  }
}

export async function check(page) {
  // Each viewport opens the entire directory. Use a fresh history per size:
  // WebKit limits a single tab to 100 pushState calls in ten seconds.
  for (const width of [390,1024,1360]) {
    const tab = await page.context().newPage()
    const errors = []
    tab.on('pageerror', e => errors.push(e.message))
    try {
      await tab.setViewportSize({width,height:870})
      await tab.emulateMedia({reducedMotion:'reduce'})
      await tab.goto(page.url())
      await tab.waitForSelector('html[data-ready=true]')
      assert.equal(await tab.locator('.lab-card:visible').count(),78)
      await density(tab,width)
      await compare(tab,width)
      assert.deepEqual(errors,[])
    } finally {
      await tab.close()
    }
  }
  await page.bringToFront()
  await page.emulateMedia({reducedMotion:'reduce'})
  await compare(page,1690)
  await expandedHints(page)
  await tallPreview(page)
}
