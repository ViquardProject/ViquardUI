import assert from 'node:assert/strict'
import { selectTier } from './motion-setup.mjs'

const frames = {
  C50:'[data-open]', C53:'[data-open]', C56:'[data-glass=panel]',
  C57:'[data-trigger]', C58:'[role=toolbar]', C59:'[data-open]'
}
const face = id => '#'+id+' .vq-sf-postcard > '+frames[id]

async function read(page,selector) {
  await page.waitForFunction(selector => {
    const el = document.querySelector(selector)
    if (!el?.offsetWidth || !el.style.getPropertyValue('--vq-ray-image').includes('data:image/png')) return false
    const css = getComputedStyle(el,'::before')
    return css.display!=='none' && +css.opacity>0 && css.backgroundImage.includes('data:image/png')
  },selector)
  const result = await page.locator(selector).evaluate(async el => {
    const image = new Image()
    image.src = el.style.getPropertyValue('--vq-ray-image').slice(4,-1).replace(/["']/g,'')
    await image.decode()
    const canvas = document.createElement('canvas')
    const w = canvas.width = image.width, h = canvas.height = image.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(image,0,0)
    const pixel = x => [...ctx.getImageData(Math.floor(x),h>>1,1,1).data]
    return { center:pixel(w/2), rim:pixel(6*w/el.getBoundingClientRect().width), area:w*h }
  })
  assert(result.center[3]>200,selector+' missing interior projection '+JSON.stringify(result))
  assert(result.area<=16000,selector+' exceeds the L1 projection budget')
  return result
}

async function carousel(page) {
  const selector = face('C56')
  const first = await read(page,selector)
  const slides = await page.locator('#C56 [data-slides]').boundingBox()
  const panel = await page.locator(selector).boundingBox()
  const x = slides.x+slides.width/3, y = slides.y+slides.height/4
  // Use the real last/first join as a colour boundary. At x=6 the flat
  // image changes as soon as the join passes x=6. A refracted ray still
  // sees the image to the right when the join is 18px inside the panel.
  const rim = [], center = []
  async function sampleAt(offset) {
    await page.mouse.move(x+panel.x-slides.x+offset,y)
    await page.waitForFunction(target => {
      const current = document.querySelector('#C56 [data-slides]').firstElementChild
      return Math.abs(current.getBoundingClientRect().left-target)<1.5
    },panel.x+offset)
    return read(page,selector)
  }
  await page.mouse.move(x,y)
  await page.mouse.down()
  try {
    for (const offset of [1,18,31]) rim.push((await sampleAt(offset)).rim)
    // Move the join across a fixed ray, double back, then continue.
    // The material must follow position even when the pointer stops.
    for (const offset of [-.12,-.06,0,.06,.12,0,.12]) {
      center.push((await sampleAt(panel.width*(.5+offset))).center)
    }
  } finally {
    await page.mouse.up()
  }
  const distance = (a,b) => Math.hypot(...a.slice(0,3).map((v,i)=>v-b[i]))
  const span=distance(center[0],center[4])
  assert(span>6 && center.slice(1,5).every((v,i)=>distance(v,center[i])<span*.55),
    'C56 should gather both slides across the reading area '+JSON.stringify(center))
  assert(distance(center[2],center[5])<2 && distance(center[4],center[6])<2,
    'C56 should not leave a trail after a reversal')
  const [firstSide,bent,lastSide] = rim
  assert(distance(firstSide,lastSide)>15 && distance(bent,firstSide)<distance(bent,lastSide)/2,
    'C56 should bend the slide boundary '+JSON.stringify(rim))
  await page.waitForFunction(() => {
    const slides = document.querySelector('#C56 [data-slides]')
    return !slides.lastElementChild.hidden && slides.querySelectorAll(':scope > div:not([hidden])').length===1
  })
  const last = await read(page,selector)
  assert(distance(first.center,last.center)>15,'C56 still projects the previous slide')
}

export async function check(page) {
  await page.locator('#lab-scenery').evaluate(el => { if(el.checked) el.click() })
  await selectTier(page,'L1','postcard glass')
  for (const id of Object.keys(frames)) {
    await page.locator('#'+id).evaluate(el => el.scrollIntoView({behavior:'instant',block:'center'}))
    if (id==='C56') await carousel(page)
    else await read(page,face(id))
    if (id==='C57') {
      await page.locator(face(id)).click()
      const actions = '#C57 [data-quick] > button'
      await Promise.all([1,2,3].map(i => read(page,actions+':nth-child('+i+')')))
      await page.locator(actions).first().click()
      await read(page,'#C57 .vq-sf-postcard > output')
      await page.keyboard.press('Escape')
    }
  }
  await page.evaluate(() => { location.hash='C56' })
  await page.locator('#lab-example #C56 .lab-stage').waitFor()
  // A plain gallery should never rasterize the five unused wallpapers.
  // A soft preview can request one independently of the gallery setting.
  const papers = () => page.evaluate(() => Array.from(document.documentElement.style)
    .filter(name => name.startsWith('--lab-paper-')))
  assert.deepEqual(await papers(), [])
  await page.locator('#lab-backgrounds button[data-paper=soft]').evaluate(el => el.click())
  await page.waitForFunction(() => getComputedStyle(document.querySelector('#C56 .lab-viewport'))
    .backgroundImage.includes('data:image/png'))
  assert.deepEqual(await papers(), ['--lab-paper-'+await page.locator('#C56').getAttribute('data-print')])
  await page.locator('#lab-backgrounds button[data-paper=plain]').evaluate(el => el.click())
  assert.deepEqual(await papers(), [])
  await read(page,'#lab-workbench[data-paper=plain] #lab-example '+face('C56'))
  await selectTier(page,'L0','postcard fallback')
  await page.waitForFunction(() => !document.querySelector('#lab-example .vq-sf-postcard :is([style*="--vq-ray-image"],[data-vq-lens])'))
}
