import assert from 'node:assert/strict'
import { mkdirSync } from 'node:fs'
import { selectTier } from './motion-setup.mjs'

const paint = page => page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
const offset = panel => panel.evaluate(el => parseFloat(el.style.translate) || 0)
const rest = panel => panel.evaluate(el => !el.style.translate && !el.style.scale)

function sampleReturn(panel) {
  return panel.evaluate(async el => {
    const frames = []
    for (let n = 0; n < 160 && el.style.translate; n++) {
      frames.push(parseFloat(el.style.translate))
      await new Promise(requestAnimationFrame)
    }
    return frames
  })
}

async function contact(page, row, advance = paint) {
  const box = await row.boundingBox()
  const x = box.x + box.width/2, y = box.y + box.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  return async (dx,dy = 0) => {
    await page.mouse.move(x + dx,y + dy)
    await advance(page)
  }
}

async function main(page) {
  const menu = page.locator('#vq-file')
  const toggle = page.locator('#C19 .vq-menu-source')
  const star = menu.locator('[data-value=star]')
  const open = () => toggle.click()
  await toggle.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  await open()
  const box = await menu.boundingBox()
  const pull = await contact(page,star)
  await pull(42)
  const first = await offset(menu)
  await pull(126)
  const far = await offset(menu)
  assert(first > 4 && first < far && far < first*2, JSON.stringify({first,far}))
  assert((await menu.boundingBox()).width > box.width)
  assert(await menu.evaluate(el => getComputedStyle(el).backgroundImage.includes('radial-gradient')))
  await page.mouse.up()
  // Sample the visible spring. It must pass home, settle and stop.
  const samples = await sampleReturn(menu)
  assert(samples.some(x => x < -1), JSON.stringify(samples))
  assert(await rest(menu))
  assert.equal(await menu.evaluate(el => el.style.getPropertyValue('--vq-graze')),'')
  assert.deepEqual(await menu.boundingBox(),box)
  await selectTier(page,'L1','menu drag')
  const drag = await contact(page,star)
  await drag(90,24)
  await drag(0)
  await page.mouse.up()
  assert(await menu.isVisible())
  assert.equal(await star.innerText(),'标星')
  // Returning to the origin with velocity still starts a spring. Measure
  // the child in isolation here. cascade() covers overlapping springs.
  await sampleReturn(menu)
  assert(await rest(menu))
  assert.deepEqual(await menu.boundingBox(),box)
  const branch = menu.locator('[data-branch=move]:visible')
  await branch.click()
  await selectTier(page,'L1','submenu pull')
  const child = menu.locator('.vq-menu-column')
  const anchor = await menu.boundingBox()
  const move = await contact(page,child.locator('[data-value="旅行"]'))
  await move(-65,4)
  assert((await offset(child)) < -5)
  assert(await rest(menu))
  assert.deepEqual(await menu.boundingBox(),anchor)
  await page.mouse.up()
  await page.keyboard.press('Escape')
  await page.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
  await open()
  assert(await rest(menu))
  await star.click()
  await menu.waitFor({state:'hidden'})
  assert.match(await page.locator('#C19 output').innerText(),/已标星/)
}

async function options(page) {
  await selectTier(page,'L1','city menu pull')
  const city = page.locator('#vq-city-picker')
  const trigger = page.locator('#C23 .lab-stage [aria-haspopup]')
  await trigger.evaluate(el => el.scrollIntoView({ block: 'center', behavior: 'instant' }))
  await trigger.click()
  const row = city.getByRole('button',{name:'北京'})
  // The panel grows from the trigger. Measure the row where the
  // pointer will actually land, after the entrance has settled.
  await city.evaluate(el => Promise.allSettled(el.getAnimations().map(a => a.finished)))
  await paint(page)
  await selectTier(page,'L1','open city menu')
  const pull = await contact(page,row)
  await pull(48)
  assert((await offset(city)) > 5)
  await pull(0)
  await page.mouse.up()
  assert(await city.isVisible())
  await row.click()
  await city.waitFor({state:'hidden'})
  assert.match(await page.locator('#C23 output').innerText(),/北京/)

  const pair = page.locator('#C37 .vq-union-menu')
  await page.locator('#C37 .vq-union [aria-haspopup]').click()
  await page.waitForSelector('#C37 .vq-union-menu:not([data-landing])')
  await selectTier(page,'L1','union menu pull')
  const move = await contact(page,pair.locator('[data-value=pin]'))
  await move(-55,14)
  assert((await offset(pair)) < -5)
  await page.mouse.up()
  assert(await pair.isVisible())
  await page.keyboard.press('Escape')
  await pair.waitFor({state:'hidden'})
}

async function interruptions(page) {
  await selectTier(page,'L1','interrupted menu pull')
  const menu = page.locator('#vq-file')
  const star = menu.locator('[data-value=star]')
  await page.locator('#C19 .vq-menu-source').click()
  const move = await contact(page,star)
  await move(90)
  await page.mouse.up()
  const regrab = await contact(page,star)
  const caught = await offset(menu)
  await paint(page)
  assert.equal(await offset(menu),caught)
  await regrab(-90)
  assert((await offset(menu)) < 0)
  await page.locator('[data-grade=L0]').evaluate(el => el.click())
  await paint(page)
  assert(await rest(menu))
  await page.mouse.up()
  const plain = await contact(page,star)
  await plain(52)
  assert(await rest(menu))
  await plain(0)
  await page.mouse.up()
  assert(await menu.isVisible())
  await page.keyboard.press('Escape')
  await menu.waitFor({state:'hidden'})
}

async function capture(page, label, boxes) {
  if (!process.env.VQ_CAPTURE && !process.argv.includes('--visual')) return
  const directory = 'artifacts/liquid-pull/cascade'
  mkdirSync(directory,{recursive:true})
  const engine = page.context().browser().browserType().name()
  const x = Math.max(0,Math.min(...boxes.map(b => b.x))-50)
  const y = Math.max(0,Math.min(...boxes.map(b => b.y))-45)
  const width = Math.max(...boxes.map(b => b.x+b.width))-x+50
  const height = Math.max(...boxes.map(b => b.y+b.height))-y+55
  await page.screenshot({path:directory+'/'+engine+'-'+label+'.png',clip:{x,y,width,height}})
}

async function cascade(page) {
  // The test clock lets a second column be caught at an exact point in
  // the first one's return, including on slow or high-refresh displays.
  const epoch = new Date()
  await page.clock.install({time:epoch})
  await page.clock.pauseAt(new Date(+epoch+1200))
  await page.reload()
  const tick = (ms = 32) => page.clock.runFor(ms)
  const grab = row => contact(page,row,() => tick())
  const root = page.locator('#vq-file')
  const trigger = page.locator('#C19 .vq-menu-source')
  const columns = root.locator('.vq-menu-column')
  const middle = columns.nth(0), last = columns.nth(1)
  const leaf = last.locator('[data-value="归档 / 去年"]')
  const archive = middle.locator('[data-branch=archive]')
  const bounds = () => Promise.all([root,middle,last].map(col => col.boundingBox()))
  await trigger.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.locator('[data-grade=L1]').evaluate(el => el.click())
  await tick(64)
  await trigger.click()
  await root.locator('[data-branch=move]:visible').click()
  await archive.click()
  await tick(240)
  const home = await bounds()
  assert(home.every(Boolean))
  await capture(page,'rest',home)

  const outer = await grab(root.locator('[data-value=star]'))
  await outer(-95,-6)
  const shifted = await bounds()
  assert(shifted[0].x < home[0].x - 8)
  assert.deepEqual(shifted.slice(1),home.slice(1))
  await capture(page,'parent',home)
  await page.mouse.up()
  await tick(620)

  const pull = await grab(middle.locator('[data-value="旅行"]'))
  await pull(-84,6)
  const moved = await bounds()
  assert.deepEqual(moved[0],home[0])
  assert.deepEqual(moved[2],home[2])
  assert(moved[1].x < home[1].x - 8 && moved[1].width > home[1].width)
  await capture(page,'middle',home)
  await page.mouse.up()
  await tick(32)

  const first = await grab(root.locator('[data-value=star]'))
  const returning = await offset(middle)
  await first(86,3)
  assert((await offset(root)) > 8)
  assert((await offset(middle)) > returning && (await offset(middle)) < 0)
  assert.deepEqual(await last.boundingBox(),home[2])
  await capture(page,'overlap',home)
  await page.mouse.up()
  const third = await grab(leaf)
  await third(0,76)
  assert((await last.boundingBox()).y > home[2].y + 5)
  assert((await offset(root)) > 0 && (await offset(middle)) < 0)
  await page.mouse.up()
  await tick()
  const reverse = await grab(leaf)
  const held = await last.boundingBox()
  await tick(620)
  assert.deepEqual(await bounds(),[home[0],home[1],held])
  await reverse(8,-100)
  assert((await last.boundingBox()).y < home[2].y - 3)
  await capture(page,'leaf',home)
  await page.mouse.up()
  await page.keyboard.press('Escape')
  assert.equal(await columns.count(),1)
  // A newly opened column must align to its parent's untransformed layout.
  const again = await grab(archive)
  await again(90,24)
  await page.mouse.up()
  await archive.press('ArrowRight')
  await tick(650)
  assert.deepEqual(await bounds(),home)
  await leaf.click()
  assert(await root.isHidden())
  assert.match(await page.locator('#C19 output').innerText(),/归档 \/ 去年/)
}

export async function check(page) {
  if (!await page.evaluate(() => matchMedia('(pointer:fine)').matches)) return
  await page.locator('[data-grade=L1]').click()
  await main(page)
  await options(page)
  await interruptions(page)
  await cascade(page)
}
