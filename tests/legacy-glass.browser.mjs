import assert from 'node:assert/strict'
import { regularText } from './regular-text.mjs'

// Exercise the surfaces that actually paint the ray bitmap. An inherited
// custom property on an empty wrapper would not satisfy this check.
const groups = [
  ['C07','#C01 .vq-primary','#C02 .vq-chip','#C06 .vq-step','#C07 .vq-choice','#C08 .vq-adjust-segments','#C09 .vq-nav-rail'],
  ['C13','#C10 .vq-nav-dock','#C11 .vq-nav-icon','#C12 .vq-toolgroup','#C13 [data-dock]','#C14 details[open] .vq-nav-list',
    '#C15 .vq-nav-search > button','#C16 .vq-playing'],
  ['C18','#C17 .vq-nav-route','#C18 .vq-nav-table'],
  ['C21',...['19','20','21','22','23'].map(id=>'#C'+id+' .vq-glass-source')],
  ['C26','#C24 .vq-field','#C25 button.vq-field','#C26 .vq-local-time','#C26 .vq-calendar-open','#C27 .vq-drop'],
  ['C29','#C28 .vq-meter-track','#C28 .vq-data-strip','#C29 .vq-notice','#C30 .vq-data-query input'],
  ['C35','#C31 .vq-data-list','#C32 .vq-data-scroll','#C33 .vq-pages','#C34 .vq-split > div',
    '#C35 .vq-order','#C36 .vq-format','#C36 .vq-field']
]

async function registered(page,[id,...selectors]) {
  await page.locator('#'+id).evaluate(el=>el.scrollIntoView({behavior:'instant',block:'center'}))
  const failure = await page.waitForFunction(list=>list.every(sel=>{
    const node = document.querySelector(sel)
    return node?.style.getPropertyValue('--vq-ray-image').includes('data:image/png')
  }),selectors,{timeout:10000}).then(()=>false,()=>true)
  const surfaces = await page.evaluate(async list=>Promise.all(list.map(async selector=>{
    const node = document.querySelector(selector)
    const property = node?.style.getPropertyValue('--vq-ray-image')
    if (!property) return [selector,'missing']
    if (![null,'::before','::after'].some(p=>getComputedStyle(node,p).backgroundImage.includes('data:image/png'))) {
      return [selector,'unpainted']
    }
    const sample = new Image()
    sample.src = property.slice(property.indexOf('data:'),property.indexOf(')')).replace(/['"]$/,'')
    await sample.decode()
    // A ray bitmap can veil the centre even when the CSS fill is clear.
    const ctx = document.createElement('canvas').getContext('2d')
    ctx.drawImage(sample,-Math.floor(sample.width/2),-Math.floor(sample.height/2))
    if(ctx.getImageData(0,0,1,1).data[3]!==0) return [selector,'opaque centre']
    return [selector,sample.naturalWidth*sample.naturalHeight]
  })),selectors)
  assert(!failure && surfaces.every(([,pixels])=>pixels>0 && pixels<=42000),JSON.stringify(surfaces))
}

// Compare a painted control in each host. The card moves to the editor,
// so its original crop cannot be inferred from the new sibling order.
async function sharedMaterial(page) {
  const panel=page.locator('#C54 [data-glass=panel][data-vq-tone]')
  const read=async()=>panel.evaluate(async el=>{
    const title=el.querySelector('summary')
    // The summary transitions its colour for 210ms when reparented.
    await Promise.allSettled(title.getAnimations().map(a=>a.finished))
    const paper=getComputedStyle(el.closest('.lab-viewport,.lab-card'))
    const face=getComputedStyle(el)
    const text=getComputedStyle(title)
    return {paper:paper.backgroundImage,crop:paper.backgroundPosition,size:paper.backgroundSize,
      tone:el.dataset.vqTone,filter:face.backdropFilter,ink:text.color,weight:text.fontWeight}
  })
  await page.locator('#C54').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  const grid=await read()
  assert.notEqual(grid.paper,'none')
  await page.evaluate(()=>{ location.hash='C54' })
  await page.locator('#lab-example #C54 .lab-viewport[data-ink]').waitFor()
  const detail=await read()
  assert(detail.paper===grid.paper,'same notification print in the grid and the editor')
  assert.deepEqual({...detail,paper:null},{...grid,paper:null})
  await page.evaluate(()=>{ location.hash='' })
  await page.locator('.lab-grid > #C54').waitFor()
}

// Inspect the shared material while both pages are still present. A check
// after transitionend alone misses a temporary opaque detail background.
async function continuity(page) {
  await registered(page,['C17','#C17 .vq-nav-route'])
  const route=page.locator('#C17 .vq-nav-route')
  const state=await route.evaluate(el=>{
    const list=el.querySelector('nav'), article=el.querySelector('article')
    const frame=getComputedStyle(el,'::before').backgroundImage
    list.querySelector('a').click()
    const moving=list.getAnimations().find(a=>a.effect.getKeyframes().some(k=>k.clipPath))
    if (moving) moving.currentTime=moving.effect.getTiming().duration*.25
    const result={unchanged:frame.includes('data:image/png') && getComputedStyle(el,'::before').backgroundImage===frame,
      background:getComputedStyle(article).backgroundColor,paint:getComputedStyle(article).backgroundImage,
      clipped:getComputedStyle(list).clipPath.includes('inset(')}
    article.querySelector('a').click()
    return result
  })
  assert.deepEqual(state,{unchanged:true,background:'rgba(0, 0, 0, 0)',paint:'none',clipped:true})
  await route.locator('article').waitFor({state:'hidden'})
  const source=page.locator('#C20 .vq-glass-source')
  await registered(page,['C20','#C20 .vq-glass-source'])
  const face=()=>source.evaluate(n=>{
    const c=getComputedStyle(n,'::before')
    return {rim:c.boxShadow,blur:c.backdropFilter || c.webkitBackdropFilter,
      rays:c.backgroundImage.includes('data:image/png')}
  })
  await page.mouse.move(1,1)
  const idle=await face()
  assert(idle.rays && idle.rim!=='none' && idle.blur.includes('blur('))
  await source.hover()
  assert.deepEqual(await face(),idle)
  await source.click()
  await page.locator('#vq-info[data-glass-ink]').waitFor()
  await page.mouse.move(1,1)
  assert.deepEqual(await face(),idle)
  await page.keyboard.press('Escape')
  await page.locator('#vq-info').waitFor({state:'hidden'})
  for(const id of ['C18','C32']) {
    await page.locator('#'+id).evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
    const header=page.locator('#'+id+' thead th[data-vq-pin]').first()
    await header.waitFor()
    assert(await header.evaluate(n=>{
      const style=getComputedStyle(n), layer=getComputedStyle(n,'::before')
      const files=n.closest('.vq-files')
      if(files){
        // At the horizontal origin every column sees the same sheet.
        // A separate filter per sticky cell makes seams over bright waves.
        const art=getComputedStyle(n.closest('.lab-card')).backgroundImage.match(/data:image\/[^"')]+/)?.[0]
        const sheet=getComputedStyle(files,'::before')
        const cells=Array.from(files.querySelectorAll('thead th'))
        return !!art && style.getPropertyValue('--vq-control-art').includes(art) &&
          sheet.content!=='none' && (sheet.backdropFilter || sheet.webkitBackdropFilter).includes('blur(') &&
          Math.abs(parseFloat(sheet.width)-files.clientWidth)<1 && Math.abs(parseFloat(sheet.height)-files.clientHeight)<1 &&
          getComputedStyle(files.querySelector('tbody')).clipPath!=='none' &&
          cells.length===3 && cells.every(cell=>getComputedStyle(cell).backgroundImage==='none' &&
            getComputedStyle(cell,'::before').content==='none')
      }
      return style.backgroundImage.includes(getComputedStyle(n.closest('.lab-card')).backgroundImage) &&
        (layer.backdropFilter || layer.webkitBackdropFilter).includes('blur(')
    }),id+' grid header must diffuse the same print as the frame')
  }
}

async function touchCallout(page) {
  const browser=page.context().browser()
  if(browser.browserType().name()==='firefox')return
  const phone=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:3})
  try {
    const url=new URL(page.url())
    url.searchParams.set('glass','1')
    url.hash='C20'
    await phone.goto(url.href)
    await phone.waitForSelector('html[data-ready=true]')
    await phone.locator('[data-grade=L2]').evaluate(el=>el.click())
    const source=phone.locator('#lab-example #C20 .vq-glass-source')
    await phone.waitForFunction(()=>document.querySelector('#C20 .vq-glass-source')?.style.getPropertyValue('--vq-ray-image'))
    const rim=()=>source.evaluate(el=>getComputedStyle(el,'::before').boxShadow)
    assert(await phone.evaluate(()=>matchMedia('(hover:none)').matches))
    const idle=await rim()
    assert.notEqual(idle,'none')
    await source.tap()
    const panel=phone.locator('#vq-info[data-glass-ink]')
    await panel.waitFor()
    await panel.evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)))
    assert.equal(await rim(),idle)
    assert(await panel.evaluate(el=>{
      const tip=getComputedStyle(el,'::after')
      const edge=getComputedStyle(el.querySelector('div'),'::before')
      const [a,b]=[...el.querySelectorAll('button')].map(n=>n.getBoundingClientRect())
      return tip.clipPath!=='none' && tip.clipPath===edge.clipPath && edge.content!=='none' &&
        Math.min(a.height,b.height)>=44 && b.left-a.right>=6
    }),'Touch popover needs a continuous tip and separate actions')
    await panel.locator('[data-close]').tap()
    await phone.locator('#vq-info').waitFor({state:'hidden'})
    assert.equal(await rim(),idle)
  } finally { await phone.close() }
}

export async function check(page) {
  await touchCallout(page)
  await page.locator('#lab-scenery').evaluate(el=>{ if(!el.checked) el.click() })
  await page.locator('[data-grade=L2]').evaluate(el=>el.click())
  await sharedMaterial(page)
  await continuity(page)
  for(const group of groups) await registered(page,group)
  await regularText(page.locator('#lab-main'))
  const sample = page.locator('#C35 .vq-order')
  const before = await sample.evaluate(el=>el.style.getPropertyValue('--vq-ray-image'))
  await page.locator('#lab-theme').evaluate(el=>el.click())
  await page.waitForFunction(previous=>{
    const next = document.querySelector('#C35 .vq-order').style.getPropertyValue('--vq-ray-image')
    return next && next!==previous
  },before)
  await registered(page,groups[4])
  assert.equal(await page.locator('#C26 .vq-local-time input[style*="--vq-ray-image"]').count(),0)
  assert.equal(await page.locator('#C35 [style*="--vq-ray-image"]').count(),0)
  await page.locator('[data-grade=L0]').evaluate(el=>el.click())
  await page.waitForFunction(()=>!document.querySelector('.lab-card [style*="--vq-ray-image:"]'))

  // The toolbar and rating already have their own glass. At 50% tint they
  // used to paint 44–60% neutral colour over a second frosted sheet.
  assert.equal(await page.locator('#lab-tint').inputValue(),'50')
  for (const [id,face] of [['C12','.vq-toolgroup'],['C40','.vq-vf']]) {
    await page.evaluate(id=>{ location.hash=id },id)
    const selector = '#lab-example #'+id+' '+face
    await page.locator(selector).waitFor()
    await page.locator('#lab-backgrounds [data-paper=coast]').click()
    await page.locator('[data-grade=L1]').evaluate(el=>el.click())
    await registered(page,[id,selector])
    const state = await page.locator(selector).evaluate(el=>{
      const paper = getComputedStyle(el.closest('.lab-viewport')).backgroundImage
      const sheet = getComputedStyle(el.closest('.lab-stage'),'::before').content
      const ctx = document.createElement('canvas').getContext('2d')
      ctx.fillStyle = getComputedStyle(el).backgroundColor
      ctx.fillRect(0,0,1,1)
      return {coast:paper.includes(document.getElementById('art-coast').textContent),
        sheet,alpha:ctx.getImageData(0,0,1,1).data[3]/255}
    })
    assert(state.coast && state.sheet==='none' && state.alpha===0,id+' '+JSON.stringify(state))
  }

  // A common sheet would also tint the space *between* unrelated controls.
  for (const id of ['C04','C19','C52','C56']) {
    await page.evaluate(id=>{ location.hash=id },id)
    const stage=page.locator('#lab-example #'+id+' .lab-stage')
    await stage.waitFor()
    assert.equal(await stage.evaluate(el=>getComputedStyle(el,'::before').content),'none',id)
    if (id==='C56') {
      const face=stage.locator('[data-vq-lens]').first()
      await face.waitFor()
      const fill=await face.evaluate(el=>getComputedStyle(el,'::before').backgroundImage)
      assert(fill.includes('data:image/png') && !fill.includes('linear-gradient'))
    }
  }

  // Read the photo behind the glyphs without filtering or painting the
  // text itself. The expanded row should never add a second grey sheet.
  await page.setViewportSize({width:412,height:900})
  await page.evaluate(()=>{location.hash='C54'})
  const panel=page.locator('#lab-example #C54 [data-glass=panel]')
  await panel.locator('summary').first().click()
  const body=panel.locator('details[open] p')
  await body.waitFor()
  const clear=await body.evaluate(n=>{
    const label=getComputedStyle(n)
    const row=getComputedStyle(n.closest('details'),'::before')
    return label.filter==='none' && (label.backdropFilter || label.webkitBackdropFilter)==='none' && label.opacity==='1' &&
      row.backgroundColor==='rgba(0, 0, 0, 0)' && label.textShadow==='none' && label.fontWeight==='400'
  })
  assert(clear,'clear foreground on expanded notification')
  for(const paper of ['coast','lake']) {
    await page.locator('#lab-backgrounds [data-paper='+paper+']').evaluate(n=>n.click())
    await page.locator('#C54 [data-glass=panel][data-vq-tone=white][data-vq-detail]').waitFor()
    const readable=await panel.evaluate(async el=>{
      await Promise.allSettled(el.getAnimations({subtree:true}).map(a=>a.finished))
      const css=getComputedStyle(el)
      const filter=css.backdropFilter || css.webkitBackdropFilter
      const native=filter.match(/brightness\(([.\d]+)(%?)\)/)
      const gain=native && Number(native[1])/(native[2] ? 100 : 1)
      const response=document.documentElement.hasAttribute('data-backdrop-tone') ?
        filter.includes('#lab-tone-white') && !/contrast|brightness/.test(filter) :
        gain>0 && gain<1 && !/url\(|contrast/.test(filter)
      const ctx=document.createElement('canvas').getContext('2d')
      const count=el.querySelector('output')
      ctx.fillStyle=getComputedStyle(count).backgroundColor
      ctx.fillRect(0,0,1,1)
      if(ctx.getImageData(0,0,1,1).data[3]!==0)return false
      const labels=el.querySelectorAll('.vq-sf-bar,summary,summary span,details[open] p,output')
      return filter.includes('blur(') && response && labels.length>=6 &&
        Array.from(labels).every(n=>{
          ctx.clearRect(0,0,1,1)
          ctx.fillStyle=getComputedStyle(n).color
          ctx.fillRect(0,0,1,1)
          return ctx.getImageData(0,0,1,1).data.every(channel=>channel>=240)
        })
    })
    assert(readable,paper+' notification must keep one readable foreground across its rows')
  }
  await page.locator('[data-grade=L0]').evaluate(n=>n.click())
  await page.waitForFunction(()=>!document.querySelector('[data-vq-tone],[data-vq-detail]'))
  await page.locator('[data-grade=L1]').evaluate(n=>n.click())
  await page.locator('#lab-backgrounds [data-paper=coast]').evaluate(n=>n.click())

  // The colour proof has to stay faithful. Only its two selectors use glass.
  await page.evaluate(()=>{ location.hash='C73' })
  await page.locator('#lab-example #C73 .vq-color[data-vq-tone]').first().waitFor()
  await registered(page,['C73','#C73 .vq-color'])
  assert.equal(await page.locator('#C73 .lab-contrast-proof[data-vq-tone]').count(),0)
  await page.evaluate(()=>{ location.hash='C74' })
  const day=page.locator('#lab-example #C74 input:not(:checked) + span[data-vq-tone]').first()
  await day.waitFor()
  await registered(page,['C74','#C74 input:not(:checked) + span','#C74 [data-weekdays]'])
  const value=await day.evaluate(n=>n.previousElementSibling.value)
  const input=page.locator('#C74 input[value="'+value+'"]')
  await input.check()
  await page.waitForFunction(v=>!document.querySelector('#C74 input[value="'+v+'"] + span[data-vq-tone]'),value)
  await input.uncheck()
  await page.locator('#C74 input[value="'+value+'"] + span[data-vq-tone]').waitFor()

  // Pinned cells must occlude scrolling labels with the same crop as
  // the surrounding photo. Check both axes, including the sticky corner.
  for (const id of ['C18','C32']) {
    await page.evaluate(id=>{ location.hash=id },id)
    const port=page.locator('#lab-example #'+id+' :is(.vq-nav-table,.vq-data-scroll)')
    await port.locator('th[data-vq-pin]').first().waitFor()
    const aligned=await port.evaluate(async el=>{
      const frame=el.closest('.lab-viewport')
      const files=el.matches('.vq-data-scroll')
      if(files) el.querySelector('table').style.minWidth='440px'
      const cells=Array.from(el.querySelectorAll('th')), seen=new Set()
      // Cover every row, including partially exposed rows, without charging
      // the mobile blur budget for rows hidden behind the header or footer.
      for(const yScroll of files ? [78,el.scrollHeight,0] : [78]){
        el.scrollTo(56,yScroll)
        await new Promise(requestAnimationFrame)
        await new Promise(requestAnimationFrame)
        if((yScroll && !el.scrollTop) || (files && !el.scrollLeft)) return false
        const art=getComputedStyle(frame).backgroundImage
        const box=frame.getBoundingClientRect()
        const start=el.querySelector('thead th').getBoundingClientRect().bottom
        const end=el.getBoundingClientRect().top+el.clientTop+el.clientHeight
        for(const th of cells){
          const css=getComputedStyle(th), rect=th.getBoundingClientRect()
          if(files && th.closest('tbody') && (rect.bottom<=start || rect.top>=end)){
            if(th.hasAttribute('data-lab-blur')) return false
            continue
          }
          const [x,y]=css.backgroundPosition.split(',')[1]?.trim().split(' ').map(parseFloat) ?? []
          const [w,h]=css.backgroundSize.split(',')[1]?.trim().split(' ').map(parseFloat) ?? []
          const layer=getComputedStyle(th,'::before')
          if(!(css.position==='sticky' && css.backgroundImage.includes(art) &&
            (layer.backdropFilter || layer.webkitBackdropFilter).includes('blur(') &&
            Math.abs(rect.left+x+w/2-box.left-box.width/2)<1 && Math.abs(rect.top+y+h/2-box.top-box.height/2)<1)) return false
          seen.add(th)
        }
      }
      return seen.size===cells.length
    })
    assert(aligned,id+' pinned background must remain aligned')
  }
  await page.locator('[data-grade=L0]').evaluate(el=>el.click())
  await page.waitForFunction(()=>!document.querySelector('[data-vq-pin]'))
}
