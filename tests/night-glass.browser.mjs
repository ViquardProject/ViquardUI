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

// 用画布读取浏览器实际合成的底色，兼容 rgb、color(srgb …) 等不同的序列化结果。
// 有实景背景时强度只调节扩散，不应向透射图像添加底色。
async function controlTint(page) {
  const samples = await page.evaluate(()=>{
    const root=document.documentElement, key='--vq-glass-tint'
    const previous=root.style.getPropertyValue(key)
    const faces=[
      ['#C01 .vq-btn:not(.vq-primary)','::before'],['#C09 [role=tablist] .vq-nav-glass','::before'],
      ['#C01 .vq-primary','::before'],['#C01 output'],['#C10 .vq-nav-dock'],['#C13 [data-dock]'],['#C38 .vq-crystal'],['#C62 .vq-crystal']
    ]
    const paint=document.createElement('canvas').getContext('2d',{willReadFrequently:true})
    paint.canvas.width=paint.canvas.height=1
    paint.globalCompositeOperation='copy'
    try {
      return [0,.5,.75,1].flatMap(tint=>{
        root.style.setProperty(key,String(tint))
        return faces.map(([selector,pseudo])=>{
          paint.fillStyle='#000'
          const style=getComputedStyle(document.querySelector(selector),pseudo)
          paint.fillStyle=style.backgroundColor
          paint.fillRect(0,0,1,1)
          return {theme:root.dataset.theme,tint,selector,filter:style.backdropFilter,alpha:paint.getImageData(0,0,1,1).data[3]}
        })
      })
    } finally {
      if(previous)root.style.setProperty(key,previous)
      else root.style.removeProperty(key)
    }
  })
  for(const {theme,tint,selector,alpha} of samples) {
    assert.equal(alpha,0,`${theme} · ${selector} 强度 ${tint} 时底色透明通道应为 0，实际为 ${alpha}`)
  }
  const blur=samples.filter(s=>s.selector===control).map(s=>Number(s.filter.match(/blur\(([.\d]+)px\)/)?.[1] ?? 0))
  assert(blur[0]===0 && blur.slice(1).every((b,i)=>b>blur[i]),'Glass diffusion must increase with strength: '+blur)
}

// No pointer interaction. Both the rail and the resting cap must use the
// current image, then release all reflected colours on a plain background.
async function switchReflection(page) {
  await page.evaluate(()=>{location.hash='C03'})
  const selector='#lab-example #C03 .vq-adjust-switch'
  await page.locator(selector).first().waitFor()
  let previous=''
  for (const paper of ['coast','lake','plain']) {
    await page.locator('#lab-backgrounds [data-paper='+paper+']').evaluate(n=>n.click())
    const sample=await page.waitForFunction(([selector,paper,previous])=>{
      const el=document.querySelector(selector)
      const tone=['paper','north','south'].map(k=>el.style.getPropertyValue('--vq-switch-'+k))
      const image=getComputedStyle(el.querySelector('.vq-adjust-path'),'::before').backgroundImage
      if (paper==='plain') return !tone.some(Boolean) && !image.includes('data:image/png')
      const shadow=getComputedStyle(el.querySelector('.vq-adjust-thumb'),'::after').boxShadow
      if (!tone.every(Boolean) || !image.includes('data:image/png') || shadow==='none') return false
      return tone[0]!==previous && tone[0]
    },[selector,paper,previous])
    previous=await sample.jsonValue()
  }
}

export async function check(page) {
  await page.locator('#lab-scenery').evaluate(el=>{if (!el.checked) el.click()})
  await page.locator('[data-grade=L2]').evaluate(el=>el.click())
  const toggle=()=>page.locator('#lab-theme').evaluate(el=>el.click())
  if(await page.locator('html').getAttribute('data-theme')!=='light') await toggle()
  await ready(page,'light')
  await controlTint(page)
  const light=await exposure(page)
  assert(light.every(({peak})=>peak>175),JSON.stringify(light))
  const button=page.locator(control).first()
  await button.hover()
  await page.waitForFunction(sel=>document.querySelector(sel).style.getPropertyValue('--vq-ray-x'),control)

  await toggle()
  await ready(page,'dark')
  await controlTint(page)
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
  await switchReflection(page)
}
