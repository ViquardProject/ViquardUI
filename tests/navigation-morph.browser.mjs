import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

// Sample animation clocks directly, including the frame immediately before
// and after reversing. Do not depend on frame rates or wall-clock sleeps.
export async function check(page) {
  await page.setViewportSize({ width: 1270, height: 850 })
  await selectTier(page, 'L1', 'matched movement')
  const samples = await page.evaluate(async () => {
    function card(id) {
      const node = document.querySelector('#C' + id)
      node.scrollIntoView({ block: 'center', behavior: 'instant' })
      return selector => node.querySelector(selector)
    }
    function seek(node, id, p) {
      const a = node.getAnimations().find(animation => animation.id === id)
      if (!a) throw Error('No ' + id + ' for ' + node.outerHTML.slice(0, 100))
      a.pause()
      a.currentTime = a.effect.getTiming().duration * p
      return a
    }
    const y = el => {
      const r = el.getBoundingClientRect()
      return r.y + r.height / 2
    }
    const tab = card('09')
    tab('#vq-tab-2').click()
    const panel = tab('#vq-panel-2')
    const reveal = seek(panel, 'vq-tab-reveal', 0)
    const clip = getComputedStyle(panel).clipPath
    reveal.finish()
    const checks = []
    for (const [id, selector] of [['13', '[data-dock] nav'], ['14', 'details[open]']]) {
      const root = card(id)(selector)
      const [first, second] = root.querySelectorAll('button')
      const mark = () => root.querySelector('.vq-nav-mark')
      second.click()
      seek(mark(), 'vq-mark', .35)
      const mid = y(mark())
      first.click()
      const back = seek(mark(), 'vq-mark', 0)
      const restarted = y(mark())
      back.finish()
      await back.finished
      checks.push({ mid, restarted, from: y(first), to: y(second), cleaned: !mark() })
    }
    const player = card('16')
    const row = player('[data-track="3"]')
    const initial = y(row)
    player('.vq-track-tabs button:nth-child(2)').click()
    const moved = seek(row, 'vq-move', 0)
    const start = y(row)
    moved.finish()
    await moved.finished
    const retained = player('[data-track="3"]') === row, final = y(row)
    const stack = card('17')
    const link = stack('nav a')
    const source = y(link.querySelector('span'))
    link.click()
    const title = stack('h4')
    const push = seek(title, 'vq-title', 0)
    const titleStart = y(title)
    push.finish()
    const list = card('31')
    const radio = list('li:last-child input')
    radio.click()
    const check = list('li:last-child label svg:last-child')
    const symbol = seek(check, 'vq-symbol', 0)
    const dy = y(check) - y(list('li:first-child label svg:last-child'))
    symbol.finish()
    const table = card('32')
    table('thead th:first-child button').click()
    const arrow = table('thead [aria-sort] svg')
    seek(arrow, 'vq-symbol', .36).finish()
    const split = card('34')
    const view = split('.vq-split'), handle = split('[role=separator]')
    const sample = (p) => {
      for (const el of [view, handle]) seek(el, 'vq-divider', p)
      const rect = view.getBoundingClientRect(), grip = handle.getBoundingClientRect()
      const x = grip.left + grip.width / 2
      return { share: (x - rect.left) * 100 / rect.width, gap: x - view.firstElementChild.getBoundingClientRect().right }
    }
    split('[data-share="70"]').click()
    const first = sample(.34)
    split('[data-share="30"]').click()
    const reverse = sample(0), end = sample(.9999)
    for (const el of [view, handle]) seek(el, 'vq-divider', 1).finish()
    return { checks, clip, row: { initial, start, retained, final }, source, titleStart, dy, first, reverse, end }
  })
  assert.match(samples.clip, /inset/)
  for (const mark of samples.checks) {
    assert(mark.mid > mark.from + 1 && mark.mid < mark.to - 1 && mark.cleaned, JSON.stringify(mark))
    assert(Math.abs(mark.mid - mark.restarted) < 1)
  }
  const { row, first, reverse, end } = samples
  assert(row.retained && Math.abs(row.initial - row.start) < 1 && row.start > row.final + 50, JSON.stringify(row))
  assert(Math.abs(samples.source - samples.titleStart) < 2)
  assert(Math.abs(samples.dy) < 1)
  assert(first.share > 51 && first.share < 69 && Math.abs(first.gap - 10) < 1)
  assert(Math.abs(first.share - reverse.share) < .2 && Math.abs(end.share - 30) < .1)
  // Flush the scroll and layout callbacks from the preceding 11
  // synchronous selections before selecting the quality for the next case.
  await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve))))
  await reverseNavigation(page)
  await reverseMenus(page)
  await interruptedPanels(page)
}

async function interruptedPanels(page) {
  for (const id of ['C22', 'C23']) {
    await selectTier(page, 'L1', id + ' panel source')
    const frames = await page.locator('#' + id).evaluate(async root => {
      const trigger = root.querySelector('.vq-glass-source')
      const panel = root.querySelector('dialog')
      trigger.scrollIntoView({ block: 'center', behavior: 'instant' })
      const frame = el => {
        const { x, y, width, height } = el.getBoundingClientRect()
        return [x, y, width, height]
      }
      const local = root.id === 'C22' && !matchMedia('(pointer:coarse)').matches
      const clock = () => panel.getAnimations().find(a => local ? a.effect.target===panel &&
        a.effect.getKeyframes().some(k=>k.transform==='scale(0.96)' || k.transform==='scale(.96)') : a.id === 'vq-morph')
      let source = frame(trigger)
      trigger.click()
      const start = frame(panel)
      const entering = clock()
      entering.pause()
      if(local) {
        entering.currentTime = entering.effect.getTiming().duration
        const [x,y,w,h] = frame(panel)
        source = [x+w*.02,y+h*.02,w*.96,h*.96]
      }
      entering.currentTime = entering.effect.getTiming().duration * .42
      const mid = frame(panel)
      panel.querySelector('[data-safe]').click()
      const returning = clock()
      returning.pause()
      returning.currentTime = 0
      const resumed = frame(panel)
      returning.currentTime = returning.effect.getTiming().duration * .99999
      const end = frame(panel)
      returning.finish()
      await returning.finished
      return { source, start, mid, resumed, end, closed: !panel.open }
    })
    for (let i = 0; i < 4; i++) {
      assert(Math.abs(frames.source[i] - frames.start[i]) < 1, JSON.stringify(frames))
      assert(Math.abs(frames.source[i] - frames.end[i]) < 1, JSON.stringify(frames))
      assert(Math.abs(frames.mid[i] - frames.resumed[i]) < 2, JSON.stringify(frames))
    }
    assert(frames.closed)
  }
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await page.waitForSelector('html[data-motion=reduce]')
  const count = await page.evaluate(() => {
    document.querySelector('#C09 #vq-tab-1').click()
    document.querySelector('#C13 [data-dock] nav button:last-child').click()
    document.querySelector('#C34 [data-share="70"]').click()
    return document.getAnimations().filter(a => ['vq-mark', 'vq-divider', 'vq-tab-reveal', 'vq-title'].includes(a.id)).length
  })
  assert.equal(count, 0)
}

async function reverseNavigation(page) {
  await selectTier(page, 'L1', 'desktop navigation')
  const states = await page.evaluate(() => {
    const card = id => {
      const root = document.querySelector('#C' + id)
      root.scrollIntoView({ block: 'center', behavior: 'instant' })
      return root
    }
    function seek(root, phase) {
      for (const a of root.getAnimations({ subtree: true })) {
        if (a.animationName || a.transitionProperty) continue
        a.pause()
        a.currentTime = phase * a.effect.getTiming().duration
      }
    }
    const center = el => {
      const range = document.createRange()
      range.selectNodeContents(el)
      const r = range.getBoundingClientRect()
      return [r.left + r.width / 2, r.top + r.height / 2]
    }
    const tabs = card('09')
    const select = i => tabs.querySelector('#vq-tab-' + i).click()
    const aperture = () => {
      const style = getComputedStyle(tabs.querySelector('[role=tabpanel]:not([hidden])'))
      return [style.opacity, style.translate, style.clipPath]
    }
    select(1)
    seek(tabs, .32)
    const tab = [aperture()]
    select(0)
    tab.push(aperture())
    const rail = card('13')
    const button = rail.querySelector('[data-fold-rail]'), dock = rail.querySelector('[data-dock]')
    const edges = () => [button.getBoundingClientRect().left, dock.getBoundingClientRect().right]
    const positions = [edges()]
    button.click()
    positions.push(edges())
    seek(rail, .28)
    positions.push(edges())
    button.click()
    positions.push(edges())
    const root = card('17').querySelector('.vq-nav-route')
    const link = root.querySelector('nav a'), back = root.querySelector(':scope > article a')
    const title = root.querySelector('h4')
    function sweep() {
      for (let i = 0; i <= 24; i++) {
        seek(root, i / 24)
        if (+getComputedStyle(back).opacity < .01) continue
        const a = back.getBoundingClientRect()
        for (const label of root.querySelectorAll('h4,.vq-return-label')) {
          if (+getComputedStyle(label).opacity < .01) continue
          const b = label.getBoundingClientRect()
          if (a.x < b.right && b.x < a.right && a.y < b.bottom && b.y < a.bottom)
            throw Error('Back arrow overlaps ' + label.textContent + ' at ' + i + '/24')
        }
      }
    }
    seek(root, 1)
    back.click()
    seek(root, 1)
    link.click()
    seek(root, .28)
    const push = center(title)
    back.click()
    const surface = root.querySelector('.vq-return-label')
    const pop = center(surface)
    seek(root, .36)
    const before = center(surface)
    link.click()
    const after = center(title)
    const cleaned = !surface.isConnected && title === document.activeElement
    sweep()
    back.click()
    sweep()
    root.dir = 'rtl'
    link.click()
    sweep()
    back.click()
    sweep()
    root.removeAttribute('dir')
    return { tab, positions, push, pop, before, after, cleaned }
  })
  const near = (x, y) => assert(Math.abs(x - y) < 1, JSON.stringify(states))
  const { tab, positions, push, pop, before, after, cleaned } = states
  // WebKit serializes the interpolated and re-applied inset with slightly
  // different last decimal digits. Compare every edge in CSS pixels.
  const edges = mask => {
    assert.match(mask, /^inset\((?:[\d.]+px ?){1,4}\)$/)
    const [top,right=top,bottom=top,left=right] = mask.match(/[\d.]+/g).map(Number)
    return [top,right,bottom,left]
  }
  assert.deepEqual(tab[0].slice(0,2), tab[1].slice(0,2))
  const initial = edges(tab[0][2]), resumed = edges(tab[1][2])
  assert(initial.some(v=>v>0), JSON.stringify(tab))
  initial.forEach((value,i)=>assert(Math.abs(value-resumed[i]) < .001, JSON.stringify(tab)))
  assert(positions[0][0] > positions[2][0] + 10)
  for (const [handle, edge] of positions) near(handle - edge, 5)
  for (const i of [0, 1]) {
    near(positions[0][i], positions[1][i])
    near(positions[2][i], positions[3][i])
    near(push[i], pop[i])
    near(before[i], after[i])
  }
  assert(cleaned)
}

async function reverseMenus(page) {
  if (!await page.evaluate(() => matchMedia('(pointer:fine)').matches && !!HTMLElement.prototype.showPopover)) return
  await selectTier(page, 'L1', 'desktop menus')
  const result = await page.evaluate(() => {
    const root = document.querySelector('#C19')
    root.scrollIntoView({ block: 'center', behavior: 'instant' })
    const trigger = root.querySelector('.vq-menu-source'), panel = root.querySelector('#vq-file')
    const click = el => el.dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }))
    const frame = (el, t = null) => {
      const a = el.getAnimations().find(a => a.id === 'vq-menu-travel')
      if (t !== null) {
        a.pause()
        a.currentTime = t * a.effect.getTiming().duration
      }
      const css = getComputedStyle(el)
      return [css.opacity, ...css.maskSize.split(' '), ...css.maskPosition.split(' ')].map(parseFloat)
    }
    const hit = (row, left) => {
      const r = row.getBoundingClientRect()
      const x = left ? r.left + 4 : r.right - 4
      return row.contains(document.elementFromPoint(x, r.top + r.height / 2))
    }
    click(trigger)
    const move = panel.querySelector('[data-branch=move]:not([data-back])')
    const opening = frame(panel, .22)
    const rootHit = hit(move, false)
    click(trigger)
    const ghost = document.querySelector('.vq-menu-after[data-depart=desktop]')
    const closed = frame(ghost), returning = frame(ghost, .19)
    click(trigger)
    const reopened = frame(panel)
    click(move)
    const child = () => panel.querySelector('.vq-menu-column')
    const part = frame(child(), .21)
    const sideHit = hit(child().querySelector('[data-branch=archive]'), child().dataset.vqSpread === 'left')
    document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }))
    const side = document.querySelector('.vq-menu-after[data-depart=side]')
    const retreat = frame(side), mid = frame(side, .21)
    click(move)
    const resumed = frame(child())
    const clean = !ghost.isConnected && !side.isConnected && panel.querySelectorAll('.vq-menu-column').length === 1
    click(trigger)
    const pair = document.querySelector('#C37')
    pair.scrollIntoView({ block: 'center', behavior: 'instant' })
    const button = pair.querySelector('.vq-union [aria-haspopup=menu]')
    const menu = pair.querySelector('.vq-union-menu')
    click(button)
    const row = [...menu.querySelectorAll('[role=menuitem]')].at(-1)
    const top = row.getBoundingClientRect().top
    const a = frame(menu,.27)
    click(button)
    const b = frame(menu)
    click(button)
    const c = frame(menu)
    const stable = !menu.inert && row.getBoundingClientRect().top === top
    click(button)
    return { opening, closed, returning, reopened, part, retreat, mid, resumed, clean, rootHit, sideHit, a, b, c, stable }
  })
  for (const [a,b] of [['opening','closed'],['returning','reopened'],['part','retreat'],['mid','resumed'],['a','b'],['b','c']]) {
    assert(result[a].every((value,i) => Math.abs(value - result[b][i]) < .01), JSON.stringify(result))
  }
  assert(result.clean && result.rootHit && result.sideHit && result.stable, JSON.stringify(result))
}
