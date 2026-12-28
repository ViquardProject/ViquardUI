import assert from 'node:assert/strict'

// Exercise the surfaces that actually paint the ray bitmap. An inherited
// custom property on an empty wrapper would not satisfy this check.
const groups = [
  ['C07','#C01 .vq-primary','#C02 .vq-chip','#C06 .vq-step','#C07 .vq-choice','#C09 .vq-nav-rail'],
  ['C13','#C11 .vq-nav-icon','#C12 .vq-toolgroup','#C13 [data-dock]','#C14 details[open] .vq-nav-list',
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
    return [selector,sample.naturalWidth*sample.naturalHeight]
  })),selectors)
  assert(!failure && surfaces.every(([,pixels])=>pixels>0 && pixels<=42000),JSON.stringify(surfaces))
}

export async function check(page) {
  await page.locator('#lab-scenery').evaluate(el=>{ if(!el.checked) el.click() })
  await page.locator('[data-grade=L2]').evaluate(el=>el.click())
  for(const group of groups) await registered(page,group)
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
}
