import assert from 'node:assert/strict'

const control = '#C01 .vq-btn:not(.vq-primary)'
const sidebar = '#lab-sidebar .lab-side-panel'

// Inspect the same swatches that supply the DOM, the displaced rim and the
// panel sampler. No screenshot thresholds on fonts, artwork or focus rings.
async function exposure(page) {
  return page.evaluate(async selector=>{
    const root=document.documentElement
    const samples=Array.from({length:5},(_,i)=>[root,'--lab-paper-'+i])
    samples.push([document.querySelector('#lab-sidebar'),'--rail-art'])
    samples.push([document.querySelector(selector),'--vq-ray-image'])
    return Promise.all(samples.map(async ([node,key])=>{
      const image=new Image()
      image.src=node.style.getPropertyValue(key).match(/data:image\/png[^"')]+/)[0]
      await image.decode()
      const canvas=document.createElement('canvas')
      canvas.width=image.width
      canvas.height=image.height
      const ctx=canvas.getContext('2d')
      ctx.drawImage(image,0,0)
      const bytes=ctx.getImageData(0,0,image.width,image.height).data
      let peak=0, low=255
      for(let i=0;i<bytes.length;i+=4) {
        if(bytes[i+3]<128) continue
        const y=.213*bytes[i]+.715*bytes[i+1]+.072*bytes[i+2]
        peak=Math.max(peak,y)
        low=Math.min(low,y)
      }
      return {key,low,peak}
    }))
  },control)
}

async function ready(page,theme) {
  await page.waitForFunction(([theme,selector])=>{
    const root=document.documentElement
    return root.dataset.theme===theme && root.hasAttribute('data-shell-art') &&
      document.querySelector('#lab-sidebar').style.getPropertyValue('--rail-art') &&
      document.querySelector(selector).style.getPropertyValue('--vq-ray-image').includes('data:image/png')
  },[theme,control],{timeout:10000})
}

export async function check(page) {
  await page.locator('#lab-scenery').evaluate(el=>{if (!el.checked) el.click()})
  await page.locator('[data-grade=L2]').evaluate(el=>el.click())
  const toggle=()=>page.locator('#lab-theme').evaluate(el=>el.click())
  if(await page.locator('html').getAttribute('data-theme')!=='light') await toggle()
  await ready(page,'light')
  const light=await exposure(page)
  assert(light.every(({peak})=>peak>175),JSON.stringify(light))
  const button=page.locator(control).first()
  await button.hover()
  await page.waitForFunction(sel=>document.querySelector(sel).style.getPropertyValue('--vq-ray-x'),control)

  await toggle()
  await ready(page,'dark')
  const dark=await exposure(page)
  assert(dark.every(({low,peak})=>low>18 && peak<62 && peak>=low),JSON.stringify(dark))
  assert(dark.slice(0,6).every(({low,peak})=>peak-low>=2),JSON.stringify(dark))
  await page.locator(sidebar).hover({position:{x:12,y:170}})
  await button.hover({position:{x:15,y:17}})
  await page.waitForFunction(sel=>document.querySelector(sel).hasAttribute('data-vq-shine'),control)
  assert(await button.evaluate(el=>{
    const face=getComputedStyle(el,'::before').backgroundImage
    return face.includes('data:image/png') && !face.includes('radial-gradient') &&
      !el.style.getPropertyValue('--vq-ray-x')
  }))
  assert(await page.locator(sidebar).evaluate(el=>!el.style.getPropertyValue('--shore') &&
    !getComputedStyle(el).backgroundImage.includes('radial-gradient')))
  assert(await page.locator('#C03 .vq-adjust-thumb,#C04 .vq-adjust-thumb,#C05 .vq-adjust-thumb,#C08 .vq-adjust-thumb').evaluateAll(thumbs=>
    thumbs.length>=5 && thumbs.every(el=>getComputedStyle(el,'::after').backgroundImage==='none' &&
      getComputedStyle(el,'::after').boxShadow!=='none')))
  await toggle()
  await ready(page,'light')
  assert((await exposure(page)).every(({peak})=>peak>175))
}
