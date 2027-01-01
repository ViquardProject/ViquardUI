import assert from 'node:assert/strict'

const paint = page => page.evaluate(() => new Promise(resolve =>
  requestAnimationFrame(()=>requestAnimationFrame(()=>resolve()))))

const row = '#C02 [role=group]'
const tags = row+' .vq-chip'
const state = page => page.locator(tags).evaluateAll(els=>els.map(el=>{
  const b = el.getBoundingClientRect(), label = el.querySelector('span')
  const style = getComputedStyle(el,'::before')
  const filter = style.backdropFilter || style.webkitBackdropFilter
  const m = new DOMMatrixReadOnly(style.transform==='none' ? undefined : style.transform)
  return {x:b.x+b.width/2,y:b.y+b.height/2,w:b.width,h:b.height,
    ink:label.getBoundingClientRect().left,caption:label.textContent,
    selected:el.querySelector('[aria-pressed]').getAttribute('aria-pressed'),
    upper:document.elementFromPoint(b.x+b.width/2,b.y+b.height/2)?.closest('.vq-chip')?.textContent,
    transform:style.transform, dx:m.e, dy:m.f, sx:m.a, sy:m.d, filter,
    tone:style.backgroundColor, shadow:style.boxShadow, clip:getComputedStyle(el).clipPath,
    visible:style.visibility,opacity:style.opacity,flex:el.hasAttribute('data-vq-flex')}
}))

async function drag(page, from, to, remove = false) {
  const items = page.locator(tags)
  const node = items.nth(from)
  await node.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await paint(page)
  const before = await state(page)
  const a = before[from], b = before[to]
  const button = node.locator(remove ? '[data-remove]' : '[aria-pressed]')
  const box = await button.boundingBox()
  const x=box.x+box.width/2, y=box.y+box.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  const move = async t => {
    await page.mouse.move(x+t*(b.x-a.x)/.94,y+t*(b.y-a.y)/.94)
    await paint(page)
    const held = await state(page), curr = held[from]
    assert(curr.flex && curr.sx > 1 && curr.sx < 1.13,JSON.stringify(curr))
    assert.match(curr.filter,/blur\(/)
    assert(Math.abs(curr.x+curr.dx-a.x-t*(b.x-a.x))<1.5,JSON.stringify(curr))
    assert(Math.abs(curr.y+curr.dy-a.y-t*(b.y-a.y))<1.5,JSON.stringify(curr))
    assert(Math.abs(curr.ink-a.ink-curr.dx)<1,'The label follows its own lens')
    if (t === 1) assert(held[to].upper?.includes(a.caption),JSON.stringify(held))
    for (const [i,item] of held.entries()) {
      const original = before[i]
      assert.equal(item.selected,original.selected)
      assert.deepEqual([item.x,item.y,item.w,item.h],[original.x,original.y,original.w,original.h])
      if (i===from) continue
      for (const k of ['ink','transform','tone','shadow','opacity','clip','visible','filter','flex']) {
        assert.equal(item[k],original[k],item.caption+' '+k)
      }
    }
    assert.equal(await page.locator(row+' canvas').count(),0)
    return curr
  }
  return {move, before, node}
}

async function crossed(page) {
  const { move, before } = await drag(page,0,1)
  await move(.16)
  await move(.62)
  const held = await move(1)
  await page.mouse.up()
  await page.locator(tags+'[data-vq-flex]').waitFor({state:'detached'})
  const returned = await state(page)
  assert(held.dx>before[0].w)
  assert(Math.abs(returned[0].dx)<.3)
  assert.equal(returned[0].selected,before[0].selected)
  await page.locator(row).evaluate(el=>el.dir='rtl')
  const reverse = await drag(page,0,1,true)
  assert((await reverse.move(1)).dx < 0)
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await page.locator(tags).count(),3)
  assert.equal(await page.locator(tags+'[data-vq-flex]').count(),0)
}

async function wrapped(page) {
  await page.locator(row).evaluate(el=>{ el.dir='ltr'; el.style.width='185px' })
  const {move, before} = await drag(page,1,2)
  assert(before[2].y>before[1].y)
  assert((await move(1)).dy>before[1].h)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('html[data-tier=L0]')
  await page.mouse.up()
  assert.equal(await page.locator(tags+'[data-vq-flex]').count(),0)
  assert.equal((await state(page))[1].selected,before[1].selected)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await page.waitForSelector('html:not([data-tier=L0])')
}

async function click(page) {
  const buttons = page.locator(tags+' [aria-pressed]')
  const target = buttons.first()
  await target.click()
  assert.equal(await target.getAttribute('aria-pressed'),'false')
  await target.press('Enter')
  assert.equal(await target.getAttribute('aria-pressed'),'true')
  await page.locator(tags+' [data-remove]').first().click()
  assert.equal(await buttons.count(),2)
  assert(await target.evaluate(el=>document.activeElement===el))
}

async function fold(page) {
  // One chip per line. Read the start and the interrupted frame in the
  // same task so no wall-clock delay can skip the fold on a slow phone.
  const group = page.locator(row)
  await group.evaluate(el => {
    el.style.width = '128px'
    el.style.boxSizing = 'content-box'
    el.style.paddingBlock = '3.5px'
    el.scrollIntoView({ block:'center', behavior:'instant' })
    el.getAnimations({ subtree:true }).forEach(a => a.finish())
  })
  const [before, first, mid, again, end] = await group.evaluate(el => {
    const height = () => el.getBoundingClientRect().height
    const remove = () => {
      el.querySelector('[data-remove]').click()
      const fold = el.getAnimations().find(a => a.id === 'vq-chip-fold')
      fold.pause()
      fold.currentTime = 0
      return fold
    }
    const before = height(), animation = remove(), first = height()
    animation.currentTime = animation.effect.getTiming().duration / 2
    const mid = height(), next = remove(), again = height()
    next.finish()
    return [before, first, mid, again, height()]
  })
  assert(Math.abs(first - before) < 1 && first > mid && mid > end)
  assert(Math.abs(again - mid) < 1, 'A second removal must resume from the visible height')
  assert(await group.evaluate(el => el === document.activeElement))
}

export async function check(page) {
  await page.locator('[data-grade=L1]').evaluate(el=>el.click())
  await crossed(page)
  await wrapped(page)
  await click(page)
  await fold(page)
}
