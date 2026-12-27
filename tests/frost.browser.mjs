import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

const surfaces = [
  ['#C01 [data-clear]','::before'], ['#C02 .vq-chip','::before'], ['#C03 .vq-adjust-thumb'],
  ['#C04 .vq-adjust-thumb'], ['#C05 .vq-adjust-thumb'], ['#C06 .vq-step','::before'],
  ['#C07 .vq-checks label'], ['#C08 .vq-adjust-segments','::before'], ['#C09 [role=tablist]','::after'],
  ['#C10 .vq-nav-dock'], ['#C11 .vq-nav-icon','::before'], ['#C13 [data-fold-rail]','::before'], ['#C12 .vq-toolgroup'],
  ['#C15 form > div'], ['#C16 .vq-playing'], ['#C18 th'], ['#C24 .vq-field'], ['#C25 button.vq-field'],
  ['#C26 .vq-field'], ['#C27 .vq-drop'], ['#C28 .vq-btn:not(.vq-primary)','::before'], ['#C29 .vq-notice'],
  ['#C30 input[type=text].vq-field'], ['#C32 thead th'], ['#C33 .vq-page-control','::before'], ['#C36 .vq-format'], ['#C37 .vq-union-film'],
  ['.lab-search'], ['#lab-settings'],
]

async function materials(page,enabled) {
  const result = await page.evaluate(targets=>targets.map(([selector,pseudo])=>{
    const node = document.querySelector(selector)
    if (!node) return [selector,'missing']
    const style = getComputedStyle(node,pseudo)
    return [selector,style.backdropFilter || style.webkitBackdropFilter || 'none']
  }),surfaces)
  for (const [name,filter] of result) {
    if (enabled) assert.match(filter,/^blur\([1-6]px\)$/,name+' must keep a simple CSS blur')
    else assert.equal(filter,'none',name+' must respect opaque display preferences')
  }
  // The backdrop must end at the painted control, including when it is
  // narrower than the header grid or the toolbar's available space.
  assert.deepEqual(await page.evaluate(()=>{
    const leaks = []
    const targets = '.vq-nav-edge,.vq-nav-scroll,.lab-toolbar,#lab-settings,.song-panel,[data-vq-pane]'
    for (const el of document.querySelectorAll(targets)) {
      for (const pseudo of ['::before','::after']) {
        const style = getComputedStyle(el,pseudo)
        if ((style.backdropFilter || style.webkitBackdropFilter || 'none') !== 'none')
          leaks.push([el.className,pseudo])
      }
    }
    return leaks
  }),[])
  assert.equal(await page.locator('.lab-card canvas:visible,#C10 [data-vq-liquid]').count(),0)
}

// Sample across the visible dock boundary, switching only the background
// filter between captures. Exposed stripes must stay sharp right up to the
// bar. Inside the bar only the backdrop should lose high-frequency detail.
async function edgeContrast(page,tier) {
  const target = page.locator('#C10 .vq-nav-browse')
  await target.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  const stripes = await page.addStyleTag({content:`
    #C10 .vq-nav-browse { background: repeating-linear-gradient(90deg,#111 0 4px,#eee 4px 8px) }
    #C10 .vq-nav-reflection, #C10 .vq-nav-scroll > *, #C10 .vq-nav-dock > *, #C10 .vq-nav-dock::before { visibility: hidden }
  `})
  const shot = async () => {
    const png = await target.screenshot({animations:'disabled'})
    return target.evaluate(async (el,bytes)=>{
      const img = new Image()
      img.src = 'data:image/png;base64,'+bytes
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img,0,0)
      const rect = el.getBoundingClientRect()
      const dock = el.querySelector('.vq-nav-dock').getBoundingClientRect()
      const upper = dock.top - rect.top < rect.height / 2
      const edge = (upper ? dock.bottom : dock.top) - rect.top
      const sign = upper ? 1 : -1
      function contrast(y) {
        const pixels = ctx.getImageData(48,Math.round(y*img.height/rect.height),img.width-96,1).data
        let low=255,high=0
        for(let i=0;i<pixels.length;i+=4) {
          low=Math.min(low,pixels[i])
          high=Math.max(high,pixels[i])
        }
        return high-low
      }
      const pixel = (x,y) => ctx.getImageData(Math.floor(x*img.width),Math.round(y*img.height/rect.height),1,1).data
      const hue = y => {
        const a = pixel(.27,y), b = pixel(.73,y)
        return Math.min(a[0]-b[0],b[2]-a[2])
      }
      const inside = edge-22*sign
      return {upper,inside:contrast(inside),outside:[2,5,11,24].map(d=>contrast(edge+d*sign)),colour:hue(inside)}
    },png.toString('base64'))
  }
  const frosted = await shot()
  const reset = await page.addStyleTag({content:`
    #C10 .vq-nav-dock, #C10 .vq-nav-browse::before { -webkit-backdrop-filter:none!important; backdrop-filter:none!important }
  `})
  const sharp = await shot()
  await reset.evaluate(node=>node.remove())
  // Paint the same pattern on the actual scroller to catch masks fading
  // text before it has passed underneath the bar.
  await stripes.evaluate(node=>{
    node.textContent = node.textContent.replace('.vq-nav-browse {','.vq-nav-scroll {')
  })
  const rows = await shot()
  // Broad colours must still pass through the surface. An opaque fill can
  // suppress the stripes just as effectively as a working backdrop blur.
  await stripes.evaluate(node=>{
    node.textContent = node.textContent.replace('.vq-nav-scroll {','.vq-nav-browse {')
      .replace(/repeating-linear-gradient.*?\)/,'linear-gradient(90deg,#ed4037 50%,#195adf 50%)')
  })
  const {colour} = await shot()
  await stripes.evaluate(node=>{
    node.textContent = node.textContent.replace('.vq-nav-browse {','.vq-nav-scroll {')
  })
  const {colour:scrollColour} = await shot()
  await stripes.evaluate(node=>node.remove())
  const {theme,tier:actual} = await page.evaluate(()=>({...document.documentElement.dataset}))
  assert.equal(actual,tier)
  console.log(tier+' background contrast',JSON.stringify({theme,frosted,sharp,rows,colour,scrollColour}))
  assert(colour>42,tier+' lost background colour in '+theme)
  assert(scrollColour>14 && scrollColour<colour,tier+' must diffuse and retain scrolling colour in '+theme)
  assert.equal(sharp.upper,page.viewportSize().width>700)
  assert(sharp.inside>20 && frosted.inside<sharp.inside*.45)
  for (const [i,n] of frosted.outside.entries()) {
    assert(n>150 && Math.abs(n-sharp.outside[i])<5, 'An exposed row was blurred at sample '+i)
    assert(Math.abs(n-rows.outside[i])<5, 'An exposed row was faded at sample '+i)
  }
}

async function palette(page) {
  const result = await page.evaluate(async ()=>{
    const root = document.documentElement
    const slider = document.querySelector('#lab-tint')
    const targets = [['#C01 [data-clear]','::before'],['#C06 .vq-step','::before'],['#C10 nav'],
      ['#C15 form > div'],['#C16 .vq-playing'],['#C24 .vq-field'],['#C32 thead th'],['#C36 .vq-format','::before']]
    const ctx = document.createElement('canvas').getContext('2d')
    const read = ([selector,pseudo]) => {
      const style = getComputedStyle(document.querySelector(selector),pseudo)
      ctx.clearRect(0,0,1,1)
      ctx.fillStyle = style.backgroundColor
      ctx.fillRect(0,0,1,1)
      return ctx.getImageData(0,0,1,1).data[3]
    }
    const levels = []
    for (const value of [0,100,50]) {
      slider.value = value
      slider.dispatchEvent(new Event('input'))
      await new Promise(requestAnimationFrame)
      levels.push(targets.map(read))
    }
    const tones = ['rose','green'].map(hue=>{
      document.querySelector('.lab-palette [data-hue='+hue+'] input').click()
      return [getComputedStyle(document.querySelector('#C24 .vq-field')).backgroundColor,
        getComputedStyle(document.querySelector('#C10 .vq-nav-glass'),'::before').backgroundColor,
        getComputedStyle(document.querySelector('#C10 .vq-nav-face .vq-nav-print svg')).color,
        getComputedStyle(document.querySelector('#C02 .vq-chip'),'::before').backgroundColor]
    })
    document.querySelector('.lab-palette [data-hue=system] input').click()
    return {targets,levels,tones,tier:root.dataset.tier}
  })
  assert.equal(result.tier,'L1')
  const [low,high,mid] = result.levels
  result.targets.forEach(([name],i)=>{
    assert(low[i]>0 && low[i]<mid[i] && mid[i]<high[i] && high[i]<255,name+' alpha '+[low[i],mid[i],high[i]])
  })
  result.tones[0].forEach((tone,i)=>assert.notEqual(tone,result.tones[1][i],'Accent ignored on surface '+i))
}

export async function check(page) {
  await selectTier(page,'L0','CSS blur')
  const supported = await page.evaluate(()=>CSS.supports('backdrop-filter','blur(1px)') ||
    CSS.supports('-webkit-backdrop-filter','blur(1px)'))
  await materials(page,supported)
  const url = new URL(page.url())
  if (supported) {
    for (const tier of ['L0','L1']) {
      for (const [width,theme] of [[1360,'light'],[390,'dark']]) {
        await page.setViewportSize({width,height:844})
        url.search = '?tier='+tier+'&glass=1&theme='+theme
        url.hash = '#C10'
        await page.goto(url.href)
        await page.waitForSelector('html[data-ready=true][data-tier='+tier+']')
        const card = page.locator('#C10')
        await card.focus()
        assert.deepEqual(await card.evaluate(el=>{
          const style = getComputedStyle(el)
          return [style.outlineStyle,style.backgroundRepeat,style.backgroundOrigin]
        }),['none','no-repeat','border-box'])
        if (tier==='L1') await palette(page)
        await edgeContrast(page,tier)
      }
    }
  }
  url.search = '?tier=L0&glass=1'
  url.hash = '#C10'
  await page.goto(url.href)
  await page.waitForSelector('html[data-ready=true][data-tier=L0][data-scenery]')
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.waitForSelector('html[data-motion=reduce]')
  await materials(page,supported)
  for (const key of ['solid','contrast']) {
    const checkbox = page.locator('#lab-'+key)
    await checkbox.evaluate(el=>el.click())
    await materials(page,false)
    await checkbox.evaluate(el=>el.click())
    await materials(page,supported)
  }
  await page.emulateMedia({forcedColors:'active'})
  await materials(page,false)
  await page.emulateMedia({forcedColors:'none'})
  await page.setViewportSize({width:1360,height:844})
  await page.locator('.lab-nav[data-scene=music]').click()
  const panel = page.locator('.song-panel')
  await panel.waitFor()
  const background = () => panel.evaluate(node=>{
    const style = getComputedStyle(node)
    return style.backdropFilter || style.webkitBackdropFilter || 'none'
  })
  assert.equal(await background(),supported ? 'blur(4px)' : 'none')
  assert.equal(await panel.locator('canvas').count(),0)
  await page.locator('#lab-solid').evaluate(el=>el.click())
  assert.equal(await background(),'none')
}
