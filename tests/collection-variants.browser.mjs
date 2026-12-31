import assert from 'node:assert/strict'
import { checkTiers } from './tier-history.mjs'

async function example(page, id) {
  const card = page.locator('#'+id)
  const stage = card.locator('.lab-stage[data-example]')
  if (!await stage.count()) await card.locator('.lab-example').click()
  await stage.waitFor()
  await stage.evaluate(async el => {
    // Switching to a wide example can move it to the next grid row. The
    // gallery compensates that shift to preserve the button under the
    // pointer. Finish the switch before the test requests a second scroll.
    await Promise.allSettled(el.getAnimations().map(a => a.finished))
    el.scrollIntoView({block:'center', behavior:'instant'})
    await new Promise(requestAnimationFrame)
  })
  return stage
}

export async function collection(page) {
  const stage = await example(page,'C31')
  const view = stage.locator('[data-window]')
  const first = view.locator('[data-key="note-0"] input')
  const last = view.locator('[data-key="note-999"] input')
  const count = stage.locator('output')
  assert.match(await stage.locator('[data-all]').textContent(),/975/)
  await first.press('Space')
  await first.press('Shift+ArrowDown')
  assert.equal(await count.textContent(),'已选 2')
  await stage.locator('[data-filter]').click()
  assert.equal(await count.textContent(),'已选 2 · 隐藏 1')
  await stage.locator('[data-filter]').click()
  await stage.locator('[data-offline]').check()
  await stage.locator('[data-archive]').click()
  assert.match(await stage.locator('[role=status]').textContent(),/已保留/)
  const list = view.locator('ol')
  await list.evaluate(node => {
    const slots = [...node.children]
    let edited = false
    const changes = new MutationObserver(() => { edited = true })
    changes.observe(node,{childList:true})
    node.reusedSlots = () => {
      if (changes.takeRecords().length) edited = true
      changes.disconnect()
      delete node.reusedSlots
      return !edited && slots.length === node.childElementCount &&
        slots.every((slot,i) => slot === node.children[i])
    }
  })
  await first.press('End')
  assert.equal(await last.isChecked(),false)
  assert.match(await last.getAttribute('aria-label'),/海岸日记.*1000/)
  assert.equal(await first.count(),0)
  assert.ok(await view.locator('li').count() < 20)
  assert(await last.evaluate(el=>el===document.activeElement))
  await last.press('Home')
  assert.equal(await first.isChecked(),true)
  assert(await first.evaluate(el=>el===document.activeElement))
  assert(await list.evaluate(node=>node.reusedSlots()), 'Home and End must reuse the mounted window')
  await stage.locator('[data-clear]').click()
  await stage.locator('[data-all]').click()
  assert.equal(await count.textContent(),'已选 975')
  await stage.locator('[data-clear]').click()
  await view.locator('[data-key="note-1"] [data-more]').click()
  await stage.locator('dialog.vq-note-menu[open][data-vq-pane]').waitFor()
  await stage.locator('[data-remove]').click()
  await view.locator('[data-key="note-2"] input:focus').waitFor()
  await page.keyboard.press('ArrowUp')
  assert.ok(await first.evaluate(el => el === document.activeElement))
}

async function pages(page) {
  const stage = await example(page,'C33')
  const input = stage.locator('[data-jump]')
  const result = stage.locator('[data-results]')
  const current = stage.locator('[aria-current=page]')
  const jump = async n => { await input.fill(String(n)); await input.press('Enter') }
  await stage.locator('[data-page="24"][aria-current]').waitFor({state:'attached'})
  await jump(97)
  assert.equal(await input.getAttribute('aria-invalid'),'true')
  const url = page.url()
  // Deliver the second edit before submitting it, even on a slow machine.
  // The outstanding result for page 25 must not overwrite this draft.
  await input.evaluate(field=>{
    const type = n => {field.value=n; field.dispatchEvent(new Event('input',{bubbles:true}))}
    type('25')
    field.form.requestSubmit()
    type('26')
  })
  await page.waitForTimeout(720)
  assert.equal(await input.inputValue(),'26')
  assert.match(await result.textContent(),/第 24 页/)
  assert.equal(await result.getAttribute('aria-busy'),null)
  assert.equal(page.url(),url)
  await input.press('Enter')
  await stage.locator('[data-page="26"][aria-current]').waitFor({state:'attached'})
  assert.match(page.url(),/#C33-notes-26$/)
  await stage.locator('[data-offline]').check()
  await jump(28)
  // Inspect the pending request in the same task as the real pointer click.
  // On a busy runner a round trip can outlast the full 270 ms response.
  const pending = await stage.evaluateHandle(root => {
    let sample
    root.querySelector('[data-retry]').addEventListener('click', () => {
      const other = root.querySelector('[data-offline]')
      other.focus()
      sample = {
        moved:document.activeElement === other,
        busy:root.querySelector('[data-results]').getAttribute('aria-busy'),
        page:root.querySelector('[aria-current=page]').textContent,
        url:location.href,
      }
    }, {once:true})
    return () => sample
  })
  await stage.locator('[data-retry]').click()
  // Moving focus while the retry loads must not replace the original
  // jump field in the previous entry's history.
  const sample = await pending.evaluate(read => read())
  await pending.dispose()
  assert(sample.moved)
  assert.equal(sample.busy,'true')
  assert.equal(sample.page,'26')
  assert.match(sample.url,/#C33-notes-26$/)
  await stage.locator('[data-page="28"][aria-current]').waitFor({state:'attached'})
  await page.evaluate(()=>history.back())
  await stage.locator('[data-page="26"][aria-current]').waitFor({state:'attached'})
  assert.ok(await input.evaluate(el=>el===document.activeElement))
  await jump(29)
  await input.press('Escape')
  assert.equal(await current.textContent(),'26')
  assert.match(await stage.locator('[role=status]').textContent(),/取消/)
}

async function split(page) {
  const stage = await example(page,'C34')
  const divider = stage.locator('[role=separator]')
  const toggle = stage.locator('[data-fold]')
  const reversal = await toggle.evaluate(button => {
    const pane = document.getElementById(button.getAttribute('aria-controls'))
    const read = () => [pane.getBoundingClientRect().x, +getComputedStyle(pane).opacity]
    button.click()
    const exit = pane.getAnimations()[0]
    const suspended = pane.inert
    if (exit) {
      exit.pause()
      exit.currentTime = exit.effect.getTiming().duration * .26
    }
    const before = read()
    button.click()
    const after = read()
    return { before, after, suspended, resumed: !pane.inert && !pane.hidden,
      enabled: document.documentElement.dataset.tier !== 'L0' && document.documentElement.dataset.motion !== 'reduce',
      moving: !!exit }
  })
  assert.ok(reversal.suspended && reversal.resumed)
  if (reversal.enabled) {
    assert.ok(reversal.moving, 'keep the exiting pane painted')
    const [x, alpha] = reversal.before
    assert.ok(alpha > 0 && alpha < 1)
    assert.ok(Math.abs(reversal.after[0] - x) < 1 && Math.abs(reversal.after[1] - alpha) < .02,
      'fold reversal starts at the current position and opacity')
  }
  await divider.press('End')
  await toggle.evaluate(button=>{
    document.querySelector('#vq-note-index [aria-current]').focus()
    button.click()
  })
  assert.ok(await toggle.evaluate(button=>button===document.activeElement))
  assert.ok(await divider.isHidden())
  await toggle.click()
  assert.equal(await divider.getAttribute('aria-valuenow'),'75')
  await divider.press('ArrowLeft')
  assert.equal(await divider.getAttribute('aria-valuenow'),'70')
  const box = await divider.boundingBox()
  await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
  await page.mouse.down()
  await page.mouse.move(box.x-65,box.y+box.height/2)
  await stage.locator('[role=separator][data-dragging]').waitFor()
  await page.keyboard.press('Escape')
  await page.mouse.up()
  assert.equal(await divider.getAttribute('aria-valuenow'),'70')
  const size = page.viewportSize()
  await page.setViewportSize({width:320,height:770})
  await stage.locator('[data-fold][aria-haspopup=dialog]').waitFor()
  await toggle.click()
  await stage.locator('dialog[open][data-vq-pane] [aria-current]').waitFor()
  const handoff = await toggle.evaluate(button => {
    const dialog = button.closest('.vq-fold').querySelector('dialog')
    const read = () => [dialog.getBoundingClientRect().x, Number(getComputedStyle(dialog).opacity)]
    dialog.getAnimations().forEach(a => a.finish())
    dialog.dispatchEvent(new Event('cancel', { cancelable:true }))
    const exit = dialog.getAnimations().find(a => a.effect.target === dialog)
    if (exit) {
      exit.pause()
      exit.currentTime = exit.effect.getTiming().duration * .4
    }
    const before = read()
    button.click()
    return { before, after:read(), active:dialog.contains(document.activeElement),
      animated:document.documentElement.dataset.tier !== 'L0' && document.documentElement.dataset.motion !== 'reduce' }
  })
  assert(handoff.active)
  if (handoff.animated) {
    assert(handoff.before[1] > 0 && handoff.before[1] < 1)
    assert(Math.abs(handoff.before[0] - handoff.after[0]) < 1 && Math.abs(handoff.before[1] - handoff.after[1]) < .02)
  }
  await page.keyboard.press('Escape')
  await stage.locator('dialog').waitFor({state:'hidden'})
  await stage.locator('[data-fold]:focus').waitFor()
  await toggle.click()
  await stage.locator('dialog #vq-note-index button').last().click()
  assert.equal(await stage.locator('strong').textContent(),'晨雾')
  await stage.locator('[data-fold]:focus').waitFor()
  assert.ok(await page.locator('#C33 nav output').isVisible())
  await page.setViewportSize(size)
  await divider.waitFor()
  // Finish the mobile-to-desktop resize before a different example is
  // scrolled into view. Keep the tier observer active across both paints.
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  assert.equal(await divider.getAttribute('aria-valuenow'),'70')
}

export async function reorder(page) {
  const stage = await example(page,'C35')
  const view = stage.locator('[data-scroll]')
  const first = view.locator('[data-item="0"]')
  const box = await view.boundingBox()
  const grip = await first.locator('[data-grip]').boundingBox()
  const x = grip.x+grip.width/2
  const drag = async () => {
    await page.mouse.move(x,grip.y+grip.height/2)
    await page.mouse.down()
    await page.mouse.move(x,box.y+box.height-4)
    await page.waitForFunction(()=>document.querySelector('#C35 [data-scroll]').scrollTop > 48)
    assert.equal(await view.locator('[data-drop]').count(),1)
    assert.ok(await view.evaluate(el=>{
      const marker = el.querySelector('[data-drop]')
      return marker && parseFloat(marker.style.getPropertyValue('--vq-row-shift')) < 0 &&
        el.querySelectorAll('[data-dragging]').length === 1
    }), 'the proposed insertion slot moves with the lifted row')
  }
  await drag()
  // Cross the eight-row FLIP limit. Restoring scrollTop and starting the
  // return must be one operation, or the first frame is outside the list.
  await page.waitForFunction(()=>Number(document.querySelector('#C35 [data-drop]')?.dataset.item) >= 9)
  await view.evaluate(el=>{
    const row = el.querySelector('[data-dragging]')
    let top
    window.addEventListener('keydown',()=>{ top = row.getBoundingClientRect().top },{capture:true,once:true})
    window.addEventListener('keydown',()=>{
      const {tier,motion} = document.documentElement.dataset
      const animated = tier !== 'L0' && motion !== 'reduce' && !matchMedia('(prefers-reduced-motion:reduce)').matches
      el.returnFrame = { jump:row.getBoundingClientRect().top-top, animated }
    },{once:true})
  })
  await page.keyboard.press('Escape')
  await page.mouse.up()
  const rewind = await view.evaluate(el=>el.returnFrame)
  if (rewind.animated) assert.ok(Math.abs(rewind.jump)<2, 'return jumped by '+rewind.jump+' px')
  assert.equal(await view.evaluate(el=>el.scrollTop),0)
  assert.equal(await view.locator('[data-dragging],[data-drop]').count(),0)
  assert.equal(await view.locator('li[style*="--vq-row-shift"]').count(),0)
  // Returning the scroll position is synchronous. The lifted card itself
  // can still be travelling back across the list.
  await first.evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)))
  assert.ok(await first.locator('[data-grip]').evaluate(el=>{
    const b=el.getBoundingClientRect()
    return el.contains(document.elementFromPoint(b.x+b.width/2,b.y+b.height/2))
  }))
  await view.evaluate(el=>{
    // The same pointer coordinates need not hit the exact centre a second
    // time if the outer document moved. Measure the actual grab point.
    el.addEventListener('pointerdown',e=>{
      el.grabOffset = e.clientY - el.querySelector('[data-item="0"] [data-grip]').getBoundingClientRect().top
    },{once:true,capture:true})
  })
  await drag()
  const end = await view.evaluate(async el=>{
    const tick = () => new Promise(resolve=>requestAnimationFrame(resolve))
    const y = window.scrollY
    // Near the bottom of a narrow gallery a downward step can be clamped.
    window.scrollBy({top:y > 4 ? -4 : 4,behavior:'instant'})
    await tick()
    await tick()
    if (window.scrollY === y || !el.querySelector('[data-dragging]')) return 0
    return el.scrollTop
  })
  assert.ok(end > 48, 'a document scroll correction must not cancel a captured grip')
  await view.evaluate(el=>{
    function sample(e) {
      if (e.clientY > el.getBoundingClientRect().top+20) return
      document.removeEventListener('pointermove',sample)
      const before = el.scrollTop
      requestAnimationFrame(()=>{
        const handle = el.querySelector('[data-dragging] [data-grip]').getBoundingClientRect()
        el.reversal = { before, after:el.scrollTop, grip:el.grabOffset, error:handle.top+el.grabOffset-e.clientY }
      })
    }
    document.addEventListener('pointermove',sample)
  })
  await page.mouse.move(x,box.y+5)
  // The scroll update and our first-frame sample use separate callbacks.
  // WebKit can report the new offset before the sample is available.
  await page.waitForFunction(start=>{
    const el = document.querySelector('#C35 [data-scroll]')
    return el.reversal && el.scrollTop < start
  },end)
  const turn = await view.evaluate(el=>el.reversal)
  assert.ok(turn.after < turn.before && Math.abs(turn.error)<2, 'first frame of reversal '+JSON.stringify(turn))
  await page.mouse.move(x,box.y+box.height*0.67)
  const stopped = await view.evaluate(async el=>{
    const tick = ()=>new Promise(resolve=>requestAnimationFrame(resolve))
    await tick()
    const start = el.scrollTop
    await tick()
    await tick()
    return start === el.scrollTop
  })
  assert.ok(stopped)
  const insertion = Number(await view.locator('[data-drop]').getAttribute('data-item'))
  await page.mouse.up()
  const pos = () => first.evaluate(el=>Array.from(el.parentNode.children).indexOf(el))
  const target = await pos()
  assert.ok(target > 1)
  assert.equal(target,insertion)
  assert.equal(await view.locator('li:first-child [data-up]').getAttribute('aria-disabled'),'true')
  assert.equal(await first.locator('[data-up]').getAttribute('aria-disabled'),'false')
  await first.locator('[data-up]').press('Enter')
  assert.equal(await pos(),target-1)
  assert.ok((await stage.locator('[role=status]').textContent()).includes('第 ' + target + ' 位'))
}

export async function reorderFromEnd(page) {
  const stage = await example(page,'C35')
  const view = stage.locator('[data-scroll]')
  const start = await view.evaluate(async el=>{
    await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished))
    el.scrollTop = el.scrollHeight
    const grip = el.querySelector('li:nth-last-child(2) [data-grip]').getBoundingClientRect()
    const box = el.getBoundingClientRect()
    return {x:grip.left+20, y:grip.top+14, bottom:box.bottom-4, top:box.top+12}
  })
  await page.mouse.move(start.x,start.y)
  await page.mouse.down()
  await page.mouse.move(start.x,start.bottom)
  await page.waitForFunction(()=>!!document.querySelector('#C35 li:last-child[data-drop=after]'))
  const edge = await view.evaluate(el=>{
    const held = el.querySelector('[data-dragging]').getBoundingClientRect()
    return held.bottom-el.querySelector('ol').getBoundingClientRect().bottom
  })
  assert.ok(Math.abs(edge)<2, 'held row escaped the last slot by '+edge+' px')
  await page.mouse.move(start.x,start.top)
  await page.waitForFunction(()=>{
    const rows = Array.from(document.querySelectorAll('#C35 [data-scroll] li'))
    const slot = rows.findIndex(row=>row.hasAttribute('data-drop'))
    return slot >= 0 && rows.findIndex(row=>row.hasAttribute('data-dragging'))-slot >= 9
  })
  const points = await view.evaluate(async el=>{
    const row = el.querySelector('[data-dragging]')
    const grip = row.querySelector('[data-grip]')
    const list = row.parentElement
    const samples = []
    for (let i=0;i<3;i++) {
      await new Promise(resolve=>requestAnimationFrame(resolve))
      samples.push(grip.getBoundingClientRect().top+14)
    }
    window.addEventListener('pointerup',()=>{
      const slot = Array.from(list.children).indexOf(list.querySelector('[data-drop]'))
      const top = row.getBoundingClientRect().top
      window.addEventListener('pointerup',()=>{
        const {tier,motion} = document.documentElement.dataset
        const animated = tier !== 'L0' && motion !== 'reduce' && !matchMedia('(prefers-reduced-motion:reduce)').matches
        el.dropFrame = {slot, actual:Array.from(list.children).indexOf(row), jump:row.getBoundingClientRect().top-top, animated}
      },{once:true})
    },{capture:true,once:true})
    return samples
  })
  await page.mouse.up()
  assert.ok(points.every(y=>Math.abs(y-start.top)<2),'grip drift '+JSON.stringify(points)+' expected '+start.top)
  const drop = await view.evaluate(el=>el.dropFrame)
  assert.equal(drop.actual,drop.slot)
  if (drop.animated) assert.ok(Math.abs(drop.jump)<2,'drop jumped by '+drop.jump+' px')
  assert.equal(await view.locator('[data-dragging],[data-drop]').count(),0)
  assert.ok((await stage.locator('[role=status]').textContent()).includes('第 ' + (drop.slot+1) + ' 位'))
}

async function interruptGlide(page, stage, paper) {
  const box = await paper.boundingBox()
  await page.mouse.move(box.x+15,box.y+14)
  const held = await stage.evaluateHandle(root => {
    const bar = root.querySelector('[role=toolbar]')
    const sheet = root.querySelector('[data-paper]')
    const frame = sheet.parentElement
    function read() {
      if (bar.offsetParent !== frame) throw Error('Toolbar lost its positioning frame')
      const b = bar.getBoundingClientRect(), p = sheet.getBoundingClientRect()
      // The absolutely positioned bar and the in-flow SVG share a frame.
      // Comparing two rounded viewport coordinates after the gallery moves
      // can introduce a 1/16384 px error in Gecko. Compare their used local
      // positions and the exact animation sample before viewport conversion.
      const t = getComputedStyle(bar), f = getComputedStyle(frame), s = getComputedStyle(sheet)
      return {
        screen:[b.x,b.y], origin:[p.x,p.y], transform:t.transform,
        paper:[t.left,t.top,t.marginLeft,t.marginTop,t.translate,
          f.paddingLeft,f.paddingTop,s.marginLeft,s.marginTop,s.translate,s.transform,
          bar.getAnimations()[0]?.currentTime]
      }
    }
    let down, progress
    // Keep the press in the middle of a real selection transition even
    // when a browser round trip takes longer than the entire animation.
    window.addEventListener('pointerdown',()=>{
      root.querySelector('[data-next]').click()
      const move = bar.getAnimations()[0]
      if (move) {
        move.currentTime = move.effect.getTiming().duration * .375
        progress = move.effect.getComputedTiming().progress
      }
      down = read()
    },{capture:true,once:true})
    return async () => {
      if (!(progress>0 && progress<1)) throw Error('expected a moving selection toolbar at pen-down')
      const frames = [read()]
      for (let i=0;i<3;i++) { await new Promise(requestAnimationFrame); frames.push(read()) }
      // The preference change may reflow the gallery above the paper.
      const preference = document.querySelector('#lab-reduce')
      const reduced = []
      preference.click()
      try {
        for (let i=0;i<3;i++) { await new Promise(requestAnimationFrame); reduced.push(read()) }
        return {down,frames,reduced,policy:document.documentElement.dataset.motion}
      } finally { preference.click() }
    }
  })
  await page.mouse.down()
  try {
    await stage.locator('[data-writing]').waitFor()
    const {down,frames,reduced,policy} = await held.evaluate(read => read())
    for (const frame of frames) assert.deepEqual(frame,down)
    assert.equal(policy,'reduce')
    for (const frame of reduced) {
      assert.deepEqual(frame.paper,down.paper,'pen-down must keep the toolbar fixed to the paper')
      assert.equal(frame.transform,down.transform)
      if (frame.origin.every((v,i)=>v===down.origin[i])) assert.deepEqual(frame.screen,down.screen)
    }
  } finally {
    await page.mouse.up()
    await held.dispose()
  }
}

async function board(page) {
  const stage = await example(page,'C36')
  const bar = stage.locator('[role=toolbar]')
  const paper = stage.locator('[data-paper]')
  const bold = bar.locator('[data-command=bold]')
  await stage.locator('[data-placement=above]').waitFor()
  await bold.dispatchEvent('pointerdown')
  await stage.locator('[data-next]').evaluate(el=>el.click())
  await bold.evaluate(el=>el.click())
  assert.equal(await paper.locator('path[data-bold]').count(),0)
  assert.equal(await bar.getAttribute('data-placement'),'below')
  await bold.press('Space')
  assert.equal(await paper.locator('path[data-bold][data-active]').count(),1)
  await bold.press('Escape')
  assert.ok(await paper.evaluate(el=>el === document.activeElement))
  const box = await paper.boundingBox()
  await page.mouse.move(box.x+15,box.y+14)
  const held = await bar.evaluateHandle(el => {
    const position = () => {
      const {x,y} = el.getBoundingClientRect()
      return [x,y]
    }
    let down
    window.addEventListener('pointerdown', () => { down = position() }, {capture:true,once:true})
    return () => [down,position()]
  })
  await page.mouse.down()
  await stage.locator('[data-writing]').waitFor()
  const before = await bar.boundingBox()
  await page.mouse.move(box.x+25,box.y+box.height*.96,{steps:6})
  assert.deepEqual(await bar.boundingBox(),before)
  const [atDown,writing] = await held.evaluate(read => read())
  await held.dispose()
  assert.deepEqual(writing,atDown,'pen-down must freeze the visible toolbar immediately')
  await page.mouse.up()
  assert.equal(await paper.locator('path').count(),3)
  assert.equal(await bar.getAttribute('data-placement'),'fixed')
  await stage.locator('[data-clear]').click()
  assert.equal(await bold.getAttribute('aria-disabled'),'true')
  await bold.press('Space')
  assert.equal(await paper.locator('path[data-bold]').count(),1)
  await interruptGlide(page,stage,paper)
}

export async function check(page) {
  // A fallback during a previous scroll would otherwise only surface as
  // a missing toolbar animation. C36 explicitly toggles Reduce Motion.
  await checkTiers(page,['L1'],async () => {
    const timeline = await page.evaluateHandle(() => {
      const events = []
      const log = event => {
        const target = event.target
        if (event.type === 'scroll' && target !== document) return
        const card = target.closest?.('.lab-card')?.id
        events.push([Math.round(performance.now()),event.type,card ?? (event.type === 'resize' ? innerWidth : scrollY)])
      }
      const types = ['pointerdown','scroll','resize']
      for (const type of types) window.addEventListener(type,log,true)
      return () => {
        for (const type of types) window.removeEventListener(type,log,true)
        return events
      }
    })
    try {
      await collection(page)
      await pages(page)
      await split(page)
      await reorder(page)
      await reorderFromEnd(page)
    } finally {
      console.log('Collection timeline', JSON.stringify(await timeline.evaluate(read => read())))
      await timeline.dispose()
    }
  })
  await board(page)
}
