import assert from 'node:assert/strict'
import { inspect, menuFrames } from './nav-menu-optics.browser.mjs'

// CDP's touch source gives Chromium pointer capture, coalesced motion, and
// real pointercancel dispatch. The virtual rAF clock keeps spring steps fixed.
export async function check(page) {
  const engine = page.context().browser()
  if (engine?.browserType().name() !== 'chromium') return
  const context = await engine.newContext({ viewport: { width: 390, height: 844 },
    hasTouch: true, isMobile: true, colorScheme: 'dark', deviceScaleFactor: 1 })
  try {
    const p = await context.newPage()
    const now = Date.now()
    await p.clock.install({ time: new Date(now) })
    await p.clock.pauseAt(new Date(now + 5000))
    const url = new URL(page.url())
    url.searchParams.set('theme', 'dark')
    await p.goto(url.href, { waitUntil: 'domcontentloaded', timeout: 60000 })
    await p.clock.runFor(1000)
    await p.waitForSelector('html[data-ready=true]')
    const session = await context.newCDPSession(p)
    const send = (type, x, y) => session.send('Input.dispatchTouchEvent',
      { type: 'touch' + type, touchPoints: x == null ? [] : [{ x, y, radiusX: 3, radiusY: 3 }] })
    await p.evaluate(() => window.addEventListener('pointermove', e => { window.touchX = e.clientX }))
    const tap = async node => {
      await send('Start', ...await point(node))
      await send('End')
    }
    const move = async (x, y) => {
      await send('Move', x, y)
      for (let j = 0; j < 15 && Math.abs((await p.evaluate(() => window.touchX ?? 0)) - x) >= 1; j++) {
        await p.clock.runFor(16)
        await p.waitForTimeout(10)
      }
      await p.clock.runFor(32)
    }
    const reveal = async node => {
      await node.evaluate(e => e.scrollIntoView({ block: 'center', behavior: 'instant' }))
      await p.clock.runFor(560)
    }
    for (const id of ['C09', 'C10', 'C16']) {
      const rail = p.locator('#' + id + ' .vq-nav-rail')
      const lens = rail.locator('.vq-nav-glass')
      await reveal(rail)
      const destination = rail.locator(':scope > :is(a,button)').last()
      await tap(destination)
      await p.clock.runFor(64)
      const [x, y] = await point(lens)
      assert.ok(Math.abs(x - (await point(destination))[0]) > 8, id + ' must be moving')
      await send('Start', x, y)
      for (let i = 0; i < 7; i++) {
        await p.clock.runFor(16)
        assert.ok(Math.abs((await point(lens))[0] - x) < .6, id + ' glass slipped at hold frame ' + i)
      }
      for (const dx of [-18, -28, 18, 31]) {
        await move(x + dx, y)
        const actual = (await point(lens))[0] - x
        assert.ok(Math.abs(actual - dx) < 1, id + ' expected ' + dx + ' got ' + actual)
      }
      await send('Cancel')
      await p.clock.runFor(900)
      assert.ok(Math.abs((await point(lens))[0] - (await point(destination))[0]) < 1, id + ' lost selection')
      // Catch a returning lens outside the last detent. A second outward
      // movement must start from the resisted position still on screen.
      const [end, center] = await point(destination)
      await send('Start', end, center)
      await move(end + 42, center)
      await p.clock.runFor(360)
      await send('End')
      await p.clock.runFor(32)
      const [recoil] = await point(lens)
      assert.ok(recoil > end + 4, id + ' missing endpoint travel')
      await send('Start', recoil, center)
      await p.clock.runFor(80)
      assert.ok(Math.abs((await point(lens))[0] - recoil) < 1, id + ' failed to catch the edge')
      await move(recoil + 14, center)
      const [pulled] = await point(lens)
      assert.ok(pulled > recoil && pulled < end + 20, id + ' reversed or escaped the rail')
      await send('Cancel')
      await p.clock.runFor(700)
      assert.ok(Math.abs((await point(lens))[0] - end) < 1, id + ' retained edge strain')
    }
    await narrowDock(p, reveal, tap)
    const seek = p.locator('#C16 [data-seek]')
    const progress = p.locator('#C16 input[type=range]')
    await reveal(seek)
    await tap(seek)
    await p.clock.runFor(550)
    await p.locator('#C16 .vq-playing').evaluate(el => el.getAnimations().forEach(a => a.finish()))
    const value = await progress.inputValue()
    const control = await seek.boundingBox()
    assert.ok(control.y + control.height <= (await progress.boundingBox()).y + .1)
    // The last pixel of the transport belongs to the button above the scrubber.
    await send('Start',control.x + control.width / 2,control.y + control.height - 1)
    await send('End')
    assert.equal(await progress.inputValue(),value)
    assert.equal(await seek.getAttribute('aria-expanded'),'false')
    const search = p.locator('#C15 [aria-controls=vq-searchbar]')
    await reveal(search)
    // Reproduce a release-only coordinate adjustment. A genuine fast
    // pull still suppresses the click even without an intermediate move.
    const states = await search.evaluate(button => [14,7].map(delta => {
      const r=button.getBoundingClientRect()
      const event = (type,dy) => new PointerEvent(type,{
        bubbles:true,cancelable:true,isPrimary:true,pointerType:'touch',pointerId:72,
        detail:type==='click'?1:0,clientX:r.x+r.width/2,clientY:r.y+r.height/2-dy
      })
      button.dispatchEvent(event('pointerdown',0))
      button.dispatchEvent(event('pointerup',delta))
      button.dispatchEvent(event('click',0))
      return button.getAttribute('aria-expanded')
    }))
    assert.deepEqual(states,['false','true'])
    await p.keyboard.press('Escape')
    await p.clock.runFor(700)
    inspect(await p.evaluate(menuFrames, { touch:true }))
    // The clock is paused. Complete the last menu's return before tapping
    // a different card so delayed focus restoration cannot move its trigger.
    const closing = p.locator('.vq-menu-after')
    await closing.evaluateAll(nodes => nodes.forEach(el => el.getAnimations({subtree:true}).forEach(a => a.finish())))
    await p.clock.runFor(480)
    await closing.waitFor({state:'detached'})
    const source = p.locator('#C23 .vq-glass-source')
    await reveal(source)
    await tap(source)
    await p.clock.runFor(480)
    const panel = p.locator('#C23 dialog')
    await panel.waitFor({state:'visible'})
    await panel.evaluate(e => e.getAnimations({ subtree: true }).forEach(a => a.finish()))
    const start = await panel.boundingBox()
    const [x, y] = await point(panel.locator('[data-handle]'))
    await send('Start', x, y)
    await p.clock.runFor(16)
    assert.deepEqual(await panel.boundingBox(), start, 'pointerdown changed sheet bounds')
    for (const dy of [-18, -70, -160]) {
      await send('Move', x, y + dy)
      await p.clock.runFor(23)
    }
    const drag = await panel.boundingBox()
    assert.ok(drag.y < start.y && drag.width > start.width && drag.width < 390)
    await send('Cancel')
    await p.clock.runFor(48)
    const turns = await panel.evaluate(el => {
      el.getAnimations({ subtree: true }).forEach(a => a.finish())
      const box = () => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return [x, y, width, height]
      }
      return [48, 82, 165, 128].map(t => {
        const before = box()
        el.querySelector('[data-expand]').click()
        const running = el.getAnimations().filter(a => a.transitionProperty)
        for (const a of running) { a.pause(); a.currentTime = 0 }
        const first = box()
        for (const a of running) a.currentTime = t
        return { before, first, at: box() }
      })
    })
    assert.deepEqual(turns[0].before, [start.x, start.y, start.width, start.height])
    for (const { before, first, at } of turns) {
      assert.ok(before.every((value, i) => Math.abs(first[i] - value) <= .1), 'discontinuous reversal')
      assert.ok(Math.abs(at[1] - first[1]) > 10, 'detent animation did not run')
    }
    // Rotate mid-flight and keep the focused city fully inside the scrollport.
    await p.keyboard.press('End')
    await p.setViewportSize({ width:480, height:220 })
    await p.clock.runFor(250)
    const short = await panel.boundingBox()
    assert.equal(short.x,8)
    assert.equal(short.width,464)
    assert.equal(short.y + short.height,212)
    assert.ok(await panel.locator('.vq-nav-list button').last().evaluate(el => {
      const row = el.getBoundingClientRect(), list = el.parentElement.getBoundingClientRect()
      return el === document.activeElement && row.top >= list.top && row.bottom <= list.bottom
    }))
    const toggle = panel.locator('[data-expand]')
    await session.send('Emulation.setTouchEmulationEnabled',{enabled:false})
    await p.clock.runFor(80)
    assert(await toggle.isVisible(),'A mouse must not remove an open touch sheet’s controls')
    await session.send('Emulation.setTouchEmulationEnabled',{enabled:true})
    await p.clock.runFor(80)
    for (const expanded of [true,false]) {
      await tap(toggle)
      await panel.evaluate(el => el.getAnimations().forEach(a => a.finish()))
      await p.clock.runFor(60)
      assert.equal(await toggle.getAttribute('aria-expanded'),String(expanded))
      assert.deepEqual(await panel.boundingBox(),expanded ? { x:0,y:12,width:480,height:208 } : short)
    }
    await tap(panel.locator('[data-safe]'))
    await panel.evaluate(el => el.getAnimations().forEach(a => a.finish()))
    await p.clock.runFor(480)
    const photo = p.locator('#C20 .vq-glass-source')
    await reveal(photo)
    await photo.evaluate(el => window.scrollBy({ top:el.getBoundingClientRect().top - 116, behavior:'instant' }))
    await p.clock.runFor(180)
    await tap(photo)
    const info = p.locator('#vq-info')
    await info.evaluate(el => el.getAnimations().forEach(a => a.finish()))
    const bubble = await info.boundingBox()
    assert.ok(bubble.y >= 8 && bubble.y + bubble.height <= (await photo.boundingBox()).y)
    await tap(info.locator('[data-close]'))
    assert.equal(await photo.getAttribute('aria-expanded'),'false')
  } finally {
    await context.close()
  }
}

async function narrowDock(page, reveal, tap) {
  const stage = page.locator('#C10 .lab-stage')
  const rail = stage.locator('.vq-nav-rail')
  const links = rail.locator('a')
  for (const [width,dir] of [[176,'ltr'],[160,'rtl'],[160,'ltr'],[176,'rtl']]) {
    await stage.evaluate((el,[w,d]) => { el.style.inlineSize=w+'px'; el.dir=d },[width,dir])
    await stage.locator(width<176 ? 'nav[data-collapsed]' : 'nav:not([data-collapsed])').waitFor()
    await reveal(rail)
    const boxes = await links.evaluateAll(rows => rows.map(el => {
      const { x,y,width,height } = el.getBoundingClientRect()
      return {y,width,height,hit:el.contains(document.elementFromPoint(x+width/2,y+height/2))}
    }))
    assert.equal(boxes.length,4)
    assert(boxes.every(b=>b.width>=44 && b.height>=44 && b.hit))
    assert.equal(new Set(boxes.map(b=>b.y)).size,width<176?2:1)
    const target = dir === 'ltr' ? links.first() : links.last()
    await tap(target)
    await page.clock.runFor(800)
    assert.equal(await target.getAttribute('aria-current'),'page')
    const lens = rail.locator('.vq-nav-glass')
    if (width<176) assert.equal(await lens.isVisible(),false)
    else assert.ok(Math.abs((await point(lens))[0] - (await point(target))[0]) < 1)
  }
  await stage.evaluate(el => { el.style.removeProperty('inline-size'); el.removeAttribute('dir') })
}

async function point(node) {
  const b = await node.boundingBox()
  assert.ok(b, 'missing geometry ' + node)
  return [b.x + b.width / 2, b.y + b.height / 2]
}
