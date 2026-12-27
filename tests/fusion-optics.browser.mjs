import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

const pair = '#C37 .vq-union'
const film = pair + ' .vq-union-film:not([data-union-end])'
const frames = page => page.evaluate(async () => {
  for (let i=0;i<3;i++) await new Promise(requestAnimationFrame)
})

// Paint a stripe wholly beyond the lower edge or halfway to the edge.
// The outside stripe can only reach the lens via the reflected path.
async function plate(page,mode) {
  await page.locator('#C37 .lab-pair-water').evaluate(async (img,mode) => {
    const box = img.getBoundingClientRect()
    const lens = img.closest('.lab-pair-head').querySelector('[data-primary]').getBoundingClientRect()
    const radius = lens.height/2, center = lens.top+radius-box.top
    const source = document.createElement('canvas')
    source.width = Math.round(box.width)
    source.height = Math.round(box.height)
    const paint = source.getContext('2d')
    paint.fillStyle = 'rgb(48,48,48)'
    paint.fillRect(0,0,source.width,source.height)
    paint.fillStyle = mode === 'outer' ? 'red' : 'blue'
    if (mode === 'outer') paint.fillRect(0,Math.ceil(center+radius+2),source.width,3*radius)
    if (mode === 'inner') paint.fillRect(0,Math.round(center+.39*radius),source.width,.21*radius)
    img.src = source.toDataURL()
    await img.decode()
  },mode)
  await frames(page)
  return page.locator(film+' canvas').evaluate(el => ({
    n:el.width, data:[...el.getContext('2d').getImageData(0,0,el.width,el.height).data]
  }))
}

function measure({n,data},outside,inside) {
  const key = [], side = []
  let echo = 0, bent = 0, leak = 0
  for (let i=0;i<n*n;i++) {
    const x = (i%n+.5)*2/n-1, y = (Math.floor(i/n)+.5)*2/n-1
    const r = Math.hypot(x,y)
    if (r>1) continue
    const red = outside.data[i*4]-data[i*4]
    const blue = inside.data[i*4+2]-data[i*4+2]
    if (r<.8 || y<0) leak = Math.max(leak,Math.abs(red))
    if (y>.65 && red>12) echo++
    if (y>.82 && blue>42) bent++
    if (r>.94 && y<-.25 && Math.abs(x)>.25) (x<0 ? key : side).push(data[i*4])
  }
  const mean = values => values.reduce((a,b)=>a+b)/values.length
  return {echo,bent,leak,glint:mean(key)-mean(side)}
}

async function sizing(page) {
  const group = page.locator(pair)
  for (const size of [96,128]) {
    await group.evaluate((el,n)=>el.style.setProperty('--vq-union-size',n+'px'),size)
    await frames(page)
    const heights = []
    for (const p of [100,42,67,0]) {
      await page.locator('#C37 input[type=range]').evaluate((el,value)=>{
        el.value = value
        el.dispatchEvent(new Event('input',{bubbles:true}))
      },p)
      const [w,h] = await page.locator(film+' canvas').evaluate(el=>[el.width,el.height])
      assert(w*h<=47000 && h>=size*.9, 'Oversized or stale canvas '+[w,h])
      heights.push(h)
      if (p===42) assert.equal(await group.locator('.vq-union-edge').isVisible(),false)
    }
    assert.equal(new Set(heights).size,1,'Density must stay stable across the pinch')
  }
}

export async function check(page) {
  await page.locator('#C37').evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await frames(page)
  for (const tier of ['L1','L2']) {
    await selectTier(page,tier,'C37 registered image')
    await page.locator(film+' canvas').waitFor()
    const flat = await plate(page,'flat')
    const result = measure(flat,await plate(page,'outer'),await plate(page,'inner'))
    console.log(tier,result)
    assert(result.echo>5 && result.leak<=1,'Exterior colour must affect only its facing rim')
    assert(result.bent>5,'A stripe inside the lens must recur along its curved shoulder')
    assert(result.glint>15,'Top-left light must depend on the surface normal')
  }
  await sizing(page)
  await page.emulateMedia({reducedMotion:'reduce'})
  await page.locator(pair+' canvas').first().waitFor({state:'detached'})
}
