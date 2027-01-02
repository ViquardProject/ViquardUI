import assert from 'node:assert/strict'

const groups=[
  [38,39,40,41,42,43],[44,45,46,47,48,49],
  [50,51,52,53,54,55],[56,57,58,59,60,61],
  [62,63,64,65,66],[67,68,69,70,71,72]
]

async function quickActionInk(page) {
  const trigger = page.locator('#C57 [data-trigger]')
  await trigger.evaluate(el => el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.locator('#C57[data-ink] [data-trigger][data-vq-lens]').waitFor()
  const colors = await trigger.evaluate(async el => {
    await Promise.allSettled(el.getAnimations().map(a => a.finished))
    const probe = document.createElement('span')
    probe.hidden = true
    probe.style.color = 'var(--vq-on-accent)'
    el.append(probe)
    const expected = getComputedStyle(probe).color
    probe.remove()
    return [getComputedStyle(el.querySelector('svg')).color, expected]
  })
  assert.equal(colors[0], colors[1], 'C57 icon must contrast with its accent lens, independently of the gallery print')
}

export async function check(page) {
  await page.setViewportSize({width:1360,height:960})
  await page.locator('#lab-scenery').evaluate(el=>{if(!el.checked)el.click()})
  await page.locator('[data-grade=L2]').evaluate(el=>el.click())
  await page.waitForFunction(()=>document.documentElement.hasAttribute('data-shell-art'))
  const full=await page.locator('html').getAttribute('data-tier')==='L2'
  const painted=ids=>ids.every(id=>{
    const card=document.getElementById('C'+id)
    if(id===71){
      const thumb=card.querySelector('.vc-compare i')
      const lens=thumb.querySelector('canvas')
      if(document.documentElement.dataset.tier==='L2')return lens?.width===64 && lens.height===64
      return lens?.width===48 && lens.height===48 && getComputedStyle(thumb,'::after').backgroundImage.includes('gradient')
    }
    return [...card.querySelectorAll('.vq-crystal')].some(node=>
      node.offsetWidth && node.style.getPropertyValue('--vq-ray-image') &&
      getComputedStyle(node,'::before').backgroundImage.includes('data:image/png'))
  })
  for(const ids of groups){
    await page.locator('#C'+ids[0]).evaluate(el=>el.scrollIntoView({behavior:'instant',block:'start'}))
    try {
      await page.waitForFunction(painted,ids,{timeout:12000})
    } catch (error) {
      const state=await page.evaluate(ids=>ids.map(id=>{
        const card=document.getElementById('C'+id)
        const faces=[...card.querySelectorAll('.vq-crystal')].filter(el=>el.offsetWidth)
        return {id,top:card.getBoundingClientRect().top,faces:faces.length,
          registered:faces.some(el=>el.style.getPropertyValue('--vq-ray-image').includes('data:image/png')),
          painted:faces.some(el=>getComputedStyle(el,'::before').backgroundImage.includes('data:image/png')),
          lens:card.querySelector('.vc-compare canvas')?.width}
      }),ids)
      console.error('Glass registration',JSON.stringify(state))
      throw error
    }
  }
  if(full) {
    const lens=page.locator('#C71 .vc-compare canvas')
    const image=await lens.evaluate(el=>el.toDataURL())
    await page.locator('#C71 input').press('Home')
    await page.waitForFunction(src=>document.querySelector('#C71 canvas').toDataURL()!==src,image)
    assert.equal(await page.locator('html').getAttribute('data-tier'),'L2')
  }
  for(const id of [50,51,52,53,59,61]) {
    const host=page.locator('#C'+id)
    await host.locator('[data-open]').click()
    const panel=host.locator('dialog')
    await page.waitForFunction(n=>{
      const dlg=document.querySelector('#C'+n+' dialog')
      return dlg.open&&getComputedStyle(dlg).backgroundImage.includes('data:image/png')
    },id)
    await page.keyboard.press('Escape')
    await panel.waitFor({state:'hidden'})
    await page.waitForFunction(n=>!document.querySelector('#C'+n+' dialog').style.getPropertyValue('--vq-environment'),id)
  }
  await page.locator('[data-grade=L1]').evaluate(el=>el.click())
  await page.setViewportSize({width:320,height:568})
  await quickActionInk(page)
  await page.setViewportSize({width:1360,height:960})
  await page.locator('#C71').evaluate(el=>el.scrollIntoView({behavior:'instant',block:'center'}))
  await page.waitForFunction(painted,[71])
  // At each stop the whole handle samples just one side of the comparison.
  for(const key of ['Home','End']) {
    await page.locator('#C71 input').press(key)
    await page.waitForFunction(colour=>{
      const lens=document.querySelector('#C71 .vc-compare i canvas')
      if(lens?.width!==48 || lens.height!==48)return false
      const pixels=lens.getContext('2d').getImageData(0,0,48,48).data
      let painted=0, chroma=0
      for(let i=0;i<pixels.length;i+=4)if(pixels[i+3]){
        painted++
        chroma=Math.max(chroma,Math.abs(pixels[i]-pixels[i+2]))
      }
      return painted>1500 && (colour ? chroma>8 : chroma===0)
    },key==='Home')
  }
  assert.equal(await page.locator('html').getAttribute('data-tier'),'L1')
  await page.locator('#lab-solid').evaluate(el=>el.click())
  await page.waitForFunction(()=>!document.querySelector('[data-shell-art],.lab-card [style*="--vq-ray-image:"],.vc-compare canvas'))
  assert.equal(await page.locator('html').getAttribute('data-tier'),'L0')
}
