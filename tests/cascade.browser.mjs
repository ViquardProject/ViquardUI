import assert from 'node:assert/strict'

const root = '#vq-file'
const columns = root+' .vq-menu-column'
const move = root+' [data-branch=move]:visible'
const archive = root+' [data-branch=archive]:visible'
const source = '#C19 .vq-menu-source'
const active = node => node.evaluate(el => document.activeElement===el)

async function point(page, side) {
  await page.locator('#C19 .vq-nav').evaluate((el,side) => {
    el.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,
      clientX:side>0 ? 36 : innerWidth-34, clientY:innerHeight-70,button:2}))
  },side)
  await page.locator(root).waitFor()
}

async function cross(page,side,tick) {
  await point(page,side)
  const parent = page.locator(move), children = page.locator(columns)
  const source = await parent.boundingBox()
  const x = source.x+source.width*(side>0 ? .2 : .8), y=source.y+source.height/2
  await page.mouse.move(x,y)
  await tick(160)
  assert.equal(await children.count(),0,'Briefly crossing a branch must not open it')
  await tick(90)
  assert.equal(await children.count(),1)
  assert.equal(await parent.getAttribute('aria-controls'),await children.first().getAttribute('id'))
  const dest = await page.locator(root+' [data-value=收件箱]').boundingBox()
  const endX=side>0 ? dest.x+3 : dest.x+dest.width-3, endY=dest.y+dest.height/2
  // The parent is at the bottom of the screen. The route to the child
  // crosses the star command for more than the normal 205 ms hover delay.
  for (const t of [.19,.25,.31]) {
    await page.mouse.move(x+(endX-x)*t,y+(endY-y)*t)
    assert(await page.locator(root+' [data-value=star]').evaluate(el=>el.matches(':hover')))
    await tick(105)
  }
  assert.equal(await children.count(),1,'Crossing a sibling on the way into a column must not collapse it')
  await page.mouse.move(endX,endY)
  await tick(230)
  assert.equal(await children.count(),1)
  const direction = await parent.locator('svg').last().evaluate(el=>new DOMMatrix(getComputedStyle(el).transform).a)
  assert.equal(direction,side,'A flipped column must point the chevron towards its actual child')
  await page.locator(archive).click()
  await tick(100)
  assert.equal(await children.count(),2)
  assert.equal(await page.locator(archive).getAttribute('aria-controls'),await children.last().getAttribute('id'))
  for(const box of await children.evaluateAll(nodes=>nodes.map(n=>{
    const r=n.getBoundingClientRect()
    return [r.left,r.top,innerWidth-r.right,innerHeight-r.bottom]
  }))) assert(Math.min(...box)>=7)
  await page.keyboard.press('Escape')
  assert(await active(page.locator(archive)))
  assert.equal(await page.locator(archive).getAttribute('aria-controls'),null)
  await page.keyboard.press('Escape')
  assert(await active(parent))
  assert.equal(await parent.getAttribute('aria-controls'),null)
  await page.keyboard.press('Escape')
  assert(await active(page.locator('#C19 .vq-menu-source')))
}

async function resize(page,tick) {
  await page.locator('#lab-search').fill('级联菜单')
  await tick(140)
  await page.evaluate(()=>window.scrollTo({top:0,behavior:'instant'}))
  await page.setViewportSize({width:420,height:740})
  await page.locator(source).click()
  await page.locator(move).click()
  await page.setViewportSize({width:1320,height:860})
  await tick(100)
  await page.locator(archive).click()
  assert.equal(await page.locator(columns).count(),0,'An open inline path stays inline when more space appears')
  await page.keyboard.press('Escape')
  assert(await active(page.locator(archive)))
  await page.keyboard.press('Escape')
  assert(await active(page.locator(move)))
  await page.keyboard.press('Escape')
}

async function dwell(page,tick) {
  await page.locator(source).click()
  await page.locator(move).hover()
  await tick(250)
  await page.locator(archive).hover()
  await tick(250)
  assert.equal(await page.locator(columns).count(),2)
  await page.locator(root+' [data-value=star]').hover()
  await tick(450)
  assert.equal(await page.locator(columns).count(),0,'Dwelling on another command must exit the branch')
  await page.locator(move).hover()
  await tick(60)
  await page.keyboard.press('Escape')
  await tick(250)
  assert(await page.locator(root).isHidden())
  assert.equal(await page.locator(columns).count(),0,'No queued hover may reopen a dismissed menu')
}

export async function check(page) {
  if (!await page.evaluate(()=>matchMedia('(pointer:fine)').matches && !!HTMLElement.prototype.showPopover)) return
  const now = new Date()
  await page.clock.install({time:now})
  await page.clock.pauseAt(new Date(+now+1800))
  await page.reload()
  const tick = ms=>page.clock.runFor(ms)
  await page.locator('#C19').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await tick(120)
  await cross(page,1,tick)
  await cross(page,-1,tick)
  await dwell(page,tick)
  await resize(page,tick)
}
