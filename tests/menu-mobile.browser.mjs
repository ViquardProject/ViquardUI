import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'
import { inspect, menuFrames } from './nav-menu-optics.browser.mjs'

const near = (actual, expected) => assert.ok(Math.abs(actual - expected) < .6, actual + ' vs ' + expected)
const sameBox = (a, b) => a.forEach((v, i) => near(v, b[i]))

// Freeze synchronously on the triggering click. A slow driver must not
// skip the short interval where the button already owns keyboard focus.
function arm(button) {
  window.addEventListener('click', () => {
    const menu = document.getElementById(button.getAttribute('aria-controls'))
    const panel = menu.closest('.vq-union-menu') || menu
    for (const a of panel.getAnimations({ subtree: true })) {
      a.pause()
      a.currentTime = 25
    }
  }, { once: true })
}

function earlyTap(button) {
  const menu = document.getElementById(button.getAttribute('aria-controls'))
  const panel = menu.closest('.vq-union-menu') || menu
  const row = menu.querySelector('[role=menuitem]:not([hidden])')
  const shell = panel.querySelector('.vq-menu-outline') || panel
  const r = row.getBoundingClientRect()
  const { left, top, right, bottom } = shell.getBoundingClientRect()
  const x = panel === menu ? r.left + 32 : (left + right) / 2
  const y = panel === menu ? r.top + 20 : (top + bottom) / 2
  return { x, y, ink: Number(getComputedStyle(row).opacity) * Number(getComputedStyle(menu).opacity),
    disabled: getComputedStyle(row).pointerEvents === 'none',
    focused: menu.contains(document.activeElement),
    hit: !!document.elementFromPoint(x,y)?.closest('[role=menuitem]'),
    outside: x < left || x > right || y < top || y > bottom }
}

function sample(button) {
  const menu = document.getElementById(button.getAttribute('aria-controls'))
  const panel = menu.closest('.vq-union-menu') || menu
  const shell = panel.querySelector('.vq-menu-outline') || panel
  const box = node => {
    const { x,y,width,height } = node.getBoundingClientRect()
    return [x,y,width,height]
  }
  const source = box(button)
  const row = menu.querySelector('[role=menuitem]:not([hidden])')
  const animations = node => node.getAnimations({subtree:true}).filter(a=>!a.transitionProperty)
  const read = (node, owner, t) => {
    const travel = node.getAnimations().find(a=>!a.animationName && !a.transitionProperty)
    const ms = travel.effect.getTiming().duration
    for (const a of [...animations(owner),...animations(button)]) {
      a.pause()
      a.currentTime = t * ms
    }
    const glass = box(node)
    const css = getComputedStyle(node)
    const radius = parseFloat(css.borderTopLeftRadius) * glass[2] / node.offsetWidth
    const glyphs = node.querySelector('.vq-menu-ink') || (panel === menu ? row : menu)
    return { glass, radius, ms, opacity:+getComputedStyle(button).opacity, ink:+getComputedStyle(glyphs).opacity }
  }
  const start = read(shell,panel,0)
  const bead = read(shell,panel,.149)
  const open = read(shell,panel,.9)
  // Keyboard movement completes the opening immediately, even if paused.
  row.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',bubbles:true,cancelable:true}))
  const current = box(panel)
  const focused = document.activeElement !== row && menu.contains(document.activeElement)
  const opacity = +getComputedStyle(button).opacity
  const neighbor = button.parentElement.querySelector(':scope > button:not([aria-haspopup])')
  const neighborVisible = !neighbor || +getComputedStyle(neighbor).opacity > 0
  button.focus({preventScroll:true})
  button.dispatchEvent(new MouseEvent('click',{detail:1,bubbles:true}))
  const ghost = panel === menu ? document.querySelector('body > .vq-menu-after') : panel
  const closed = ghost.inert && !ghost.contains(document.activeElement)
  const exit = read(ghost,ghost,0)
  const out = read(ghost,ghost,.53)
  const landing = read(ghost,ghost,.87)
  for (const a of [...animations(ghost),...animations(button)]) a.finish()
  return { source,start,bead,open,current,focused,opacity,neighborVisible,closed,exit,out,landing }
}

async function touch(page, id) {
  const trigger = page.locator(id === 'commands-C11' ? '#C11 .lab-more' : '[aria-controls="' + id + '"]').first()
  await trigger.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await selectTier(page,id === 'vq-file' ? 'L2' : 'L1',id)
  await trigger.evaluate(arm)
  await trigger.tap()
  const point = await trigger.evaluate(earlyTap)
  assert.equal(point.ink,0,id)
  assert(point.focused && point.disabled && !point.hit,JSON.stringify({id,point}))
  if (id !== 'vq-thread-menu') assert(point.outside,id)
  await page.touchscreen.tap(point.x,point.y)
  assert.equal(await trigger.getAttribute('aria-expanded'),'true',id + ' triggered an invisible command')
  const f = await trigger.evaluate(sample)
  sameBox(f.source,f.start.glass)
  near(f.start.radius,Math.min(f.source[2],f.source[3])/2)
  assert(f.focused && f.neighborVisible && f.closed,JSON.stringify({id,f}))
  assert.equal(f.opacity,0,id)
  assert.equal(f.open.ink,1)
  sameBox(f.current,f.exit.glass)
  assert.equal(f.out.ink,0,id + ' compressed labels')
  assert(f.out.glass[2] < f.current[2] * .65)
  sameBox(f.landing.glass,f.source)
  if (id !== 'vq-file') {
    assert.equal(f.start.ms,418)
    assert.equal(f.exit.ms,321)
    near(f.bead.glass[2],f.bead.glass[3])
    assert(f.bead.glass[2] > f.source[2])
    assert.equal(f.bead.ink,0)
  }
  await page.waitForFunction(id => {
    const trigger = document.querySelector('[aria-controls="' + id + '"]')
    return !document.querySelector('.vq-menu-after,[data-landing]') &&
      trigger.getAttribute('aria-expanded') === 'false' && +getComputedStyle(trigger).opacity > .8
  },id)
}

async function rename(page) {
  const edit = page.locator('[aria-controls=vq-edit]')
  await edit.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await selectTier(page,'L1','toolbar rename')
  await edit.tap()
  await page.waitForSelector('#vq-edit:not([data-flow])')
  const state = await edit.evaluate(button => {
    const group = button.closest('.vq-toolgroup')
    document.querySelector('#vq-edit [data-value=edit]').click()
    for (const a of group.getAnimations({subtree:true})) {
      a.pause()
      a.currentTime = 180
    }
    const box = group.getBoundingClientRect(), done = button.getBoundingClientRect()
    // WebKit appends a layout newline to the inline-flex button's innerText.
    const result = {
      label: button.innerText.trim(), name: button.getAttribute('aria-label'),
      opacity: +getComputedStyle(button).opacity, inside: done.right <= box.right + 1,
      focused: document.activeElement === document.querySelector('#C12 input')
    }
    for (const a of group.getAnimations({subtree:true})) a.finish()
    return result
  })
  assert.equal(state.label,'完成')
  assert.equal(state.name,'完成')
  assert(state.opacity > .9 && state.inside && state.focused, JSON.stringify(state))
  await page.keyboard.press('Escape')
  await page.locator('.vq-menu-after').waitFor({state:'detached'})
}

export async function check(page) {
  const browser = page.context().browser()
  if (browser.browserType().name() === 'firefox') return
  const phone = await browser.newPage({hasTouch:true,isMobile:true,viewport:{width:393,height:852}})
  const errors = []
  phone.on('pageerror', e=>errors.push(e.message))
  try {
    await phone.goto(page.url())
    await phone.waitForSelector('html[data-ready=true]')
    for (const id of ['vq-path','commands-C11','vq-edit','vq-file','vq-thread-menu']) await touch(phone,id)
    await selectTier(phone,'L1','interrupted ellipsis')
    inspect(await phone.evaluate(menuFrames,{touch:true,id:'vq-edit'}))
    await phone.keyboard.press('Escape')
    await phone.locator('.vq-menu-after').waitFor({state:'detached'})
    const edit = phone.locator('[aria-controls=vq-edit]')
    await edit.tap()
    await phone.locator('#vq-edit [data-value=star]').tap()
    assert.equal(await phone.locator('#C12 .lab-stage output').first().innerText(),'已标星')
    await phone.locator('.vq-menu-after').waitFor({state:'detached'})
    await rename(phone)
    assert.deepEqual(errors,[])
  } finally { await phone.close() }
}
