import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'
import limits from '../spec/budgets.json' with {type:'json'}

const settle = page=>page.evaluate(async()=>{
  for (let i=0;i<4;i++) await new Promise(requestAnimationFrame)
})

async function read(page, tier) {
  await selectTier(page,tier,'adaptive search and tags')
  await settle(page)
  const view = await page.evaluate(()=>{
    const form = document.querySelector('#C15 form')
    const input = form.querySelector('input')
    const tag = document.querySelector('#C75 [data-vq-rim]')
    const ink = getComputedStyle(tag,'::before')
    const box = tag.getBoundingClientRect()
    const root = getComputedStyle(document.documentElement)
    const prices = []
    for (const el of document.querySelectorAll('#C15 [data-vq-pane]')) {
      for (const layer of [null,'::before']) {
        const style = getComputedStyle(el,layer)
        if (layer && style.content==='none') continue
        const radius = Number((style.backdropFilter || style.webkitBackdropFilter || '').match(/blur\(([\d.]+)px\)/)?.[1] ?? 0)
        if (radius) prices.push({radius, clear:el.hasAttribute('data-clear'),
          pixels:(el.offsetWidth + radius*6)*((layer ? parseFloat(style.height) : el.offsetHeight)+radius*6)*devicePixelRatio**2})
      }
    }
    // Decorations must leave the reservations of both open panels intact.
    let preview = 0
    for (const face of document.querySelectorAll('[data-lab-blur]')) {
      const halo = 6*Number(face.dataset.labBlur)
      const rect = face.getBoundingClientRect()
      preview += (Math.ceil(rect.width)+halo)*(Math.ceil(rect.height)+halo)*devicePixelRatio**2
    }
    return {preview,value:input.value,focus:document.activeElement===input,selection:[input.selectionStart,input.selectionEnd],
      form:form.hasAttribute('data-vq-pane'),bend:root.getPropertyValue('--vq-bend').trim(), prices,
      size:[box.width,box.height],face:ink.backgroundImage, time:parseFloat(ink.transitionDuration)}
  })
  assert(view.form && view.focus)
  assert.equal(view.value,'组件')
  assert.deepEqual(view.selection,[0,1])
  assert(view.prices.reduce((total,p)=>total+p.pixels,view.preview) <= (tier==='L0' ? 0 : limits.tiers[tier].liveBlurPx))
  assert(view.prices.every(p=>p.radius<=(tier==='L2' && p.clear ? 10 : 6)))
  if (tier!=='L2') assert(!view.bend.includes('url('))
  if (tier==='L0') {
    assert.equal(view.face,'none')
    assert.equal(view.time,0)
  } else {
    assert(view.face.includes('gradient'))
    assert(view.time>0)
  }
  return view
}

async function lens(page) {
  await selectTier(page,'L1','floating lens')
  await page.locator('#lab-options').click()
  await page.locator('#lab-specimen').check()
  const lens=page.locator('#lab-lens')
  await page.locator('#lab-settings').waitFor({state:'hidden'})
  await page.locator('#lab-free').click()
  await lens.click({trial:true})
  await lens.evaluate(el=>{
    for(let i=0;i<32 && !el.hasAttribute('data-free');i++)
      el.dispatchEvent(new KeyboardEvent('keydown',{key:'ArrowDown',shiftKey:true,bubbles:true}))
  })
  await page.locator('#lab-lens[data-free] .lab-reading').first().waitFor({state:'attached'})
  await selectTier(page,'L0','release floating mirror')
  await page.locator('#lab-lens .lab-reading').first().waitFor({state:'detached'})
  assert(await page.locator('#lab-home').isVisible())
  await lens.press('Escape')
  assert(await page.locator('#lab-home').isHidden())
}

async function forcedColors(page) {
  await page.emulateMedia({forcedColors:'active'})
  if (!await page.evaluate(()=>matchMedia('(forced-colors:active)').matches)) return
  await page.waitForSelector('html[data-tier=L0]')
  const state = await page.evaluate(()=>{
    const row = document.querySelector('#C35 .vq-order li')
    const edges = ['before','after'].map(edge=>{
      row.dataset.drop=edge
      const style=getComputedStyle(row,'::after')
      return [style.borderTopStyle,style.borderTopWidth,edge==='before' ? style.top : style.bottom]
    })
    delete row.dataset.drop
    const marker = getComputedStyle(document.querySelector('#C67 .vc-wheel i'),'::after')
    const bar = getComputedStyle(document.querySelector('#C69 .vc-meter i'))
    // Some engines emulate the media query without exposing forced-color-adjust.
    // Check the painted system colour on every engine as well as the opt-out
    // wherever that property is implemented.
    const swatch = document.createElement('span')
    swatch.style.cssText = 'background:Highlight;forced-color-adjust:none'
    document.body.append(swatch)
    const highlight = getComputedStyle(swatch).backgroundColor
    swatch.remove()
    return {edges,highlight,colors:[marker.backgroundColor,bar.backgroundColor],
      supported:CSS.supports('forced-color-adjust','none'),
      adjust:[marker.forcedColorAdjust,bar.forcedColorAdjust]}
  })
  assert.deepEqual(state.edges,[['solid','2px','0px'],['solid','2px','0px']])
  assert.notEqual(state.highlight,'rgba(0, 0, 0, 0)')
  assert.deepEqual(state.colors,[state.highlight,state.highlight])
  if (state.supported) assert.deepEqual(state.adjust,['none','none'])
}

export async function check(page) {
  await page.locator('#C15').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.locator('#C15 [data-search-variant=panel]').click()
  await page.locator('#C15 [aria-controls=vq-searchbar]').click()
  const field = page.locator('#C15 input')
  await field.fill('组件')
  await page.locator('#C15 [role=option]').first().waitFor()
  await field.evaluate(input=>input.setSelectionRange(0,1))
  const base = await read(page,'L0')
  const light = await read(page,'L1')
  const optical = await read(page,'L2')
  assert.deepEqual(base.size,light.size)
  assert.deepEqual(light.size,optical.size)
  assert.notEqual(optical.face,light.face)
  await read(page,'L1')
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('html[data-tier=L0]')
  await read(page,'L0')
  await field.press('Escape')
  assert.equal(await page.locator('#C15 form[data-vq-pane]').count(),0)
  await page.emulateMedia({reducedMotion:'no-preference'})
  await lens(page)
  await forcedColors(page)
}
