import assert from 'node:assert/strict'

// A spring can write its terminal pose in the very frame in which a
// waitForFunction resolves. Give WebKit a paint between that write (or a
// layer mutation) and the screenshot. Never retry a pixel comparison.
async function afterPaint(page) {
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))))
}

export async function paintedFrame(page, options) {
  await afterPaint(page)
  // There are no editors in the clips. Preserve page styles instead of
  // overriding and restoring caret-color on every input for every shot.
  return page.screenshot({ ...options, caret: 'initial' })
}

// At the last fraction of lift the lens is already optically flat. Compare
// the painted strokes on both sides of the identity transform. A DOMRect
// alone misses the one-pixel rounding jump of composited SVGs in Chromium.
export async function landingInk(page, rail) {
  const clip = await rail.boundingBox()
  const icons = await rail.locator('[data-vq-sample] svg').evaluateAll((nodes, rect) =>
    nodes.map(node => {
      const box = node.getBoundingClientRect()
      return [box.x + box.width/2 - rect.x,box.y + box.height/2 - rect.y]
    }),clip)
  assert.equal(icons.length,4)
  const snapshot = async () => (await paintedFrame(page, { clip, scale: 'css' })).toString('base64')
  const resting = await snapshot()
  let landing
  try {
    await rail.evaluate(el => el.style.setProperty('--vq-lifted','.001'))
    landing = await snapshot()
  } finally {
    await rail.evaluate(el => el.style.setProperty('--vq-lifted','0'))
  }
  const { shifts, ink } = await page.evaluate(async ({ icons, resting, landing }) => {
    async function centers(data) {
      const img = new Image()
      img.src = 'data:image/png;base64,' + data
      await img.decode()
      const canvas = document.createElement('canvas')
      canvas.width = img.width
      canvas.height = img.height
      const ctx = canvas.getContext('2d')
      ctx.drawImage(img,0,0)
      return icons.map(([cx,cy]) => {
        const pixels = ctx.getImageData(Math.round(cx)-15,Math.round(cy)-15,30,30).data
        let sx = 0, sy = 0, mass = 0
        for (let i = 0; i < 900; i++) {
          const k = i*4
          const weight = Math.max(0,138 - Math.min(pixels[k],pixels[k+1],pixels[k+2]))
          sx += (i%30)*weight
          sy += Math.floor(i/30)*weight
          mass += weight
        }
        return [sx/mass,sy/mass,mass]
      })
    }
    const a = await centers(resting), b = await centers(landing)
    return { shifts:a.map(([x,y],i) => Math.hypot(b[i][0]-x,b[i][1]-y)), ink:a.map((item,i) => [item[2],b[i][2]]) }
  },{icons,resting,landing})
  if (!shifts.every(px => px < .4)) {
    console.error('Dock ink geometry', JSON.stringify({icons,clip,ink,shifts}))
    console.error('Dock resting PNG', resting)
    console.error('Dock landing PNG', landing)
  }
  assert(ink.every(([a,b]) => a > 0 && b > 0), 'Missing dock ink on landing ' + JSON.stringify(ink))
  assert(shifts.every(px => px < .4), 'Dock icon jumped on landing ' + JSON.stringify(shifts))
}

// Use the actual selected lettering, capsule and backdrop in every shot.
// Zeroing just the displacement retains the filter's rasterization.
// Removing the filter separately gives us the original ink.
async function frames(page, face) {
  const clip = await face.boundingBox()
  const snap = async () => (await paintedFrame(page, { clip, scale: 'css' })).toString('base64')
  const filter = await face.evaluate(el => el.style.filter)
  const id = filter.match(/#([\w-]+)/)?.[1]
  assert(id, 'The lifted face needs its local refraction filter')
  const warp = page.locator('#' + id + ' feDisplacementMap')
  const scale = await warp.getAttribute('scale')
  assert(Number(scale) > 0, 'No displacement on the lifted face')
  assert(Number(scale) <= 5, 'Excessive displacement across glyphs')
  const bent = await snap()
  try {
    await warp.evaluate(el => el.setAttribute('scale', '0'))
    const neutral = await snap()
    await face.evaluate(el => { el.style.filter = 'none' })
    const flat = await snap()
    await face.evaluate(el => { el.style.visibility = 'hidden' })
    return [bent, neutral, flat, await snap()]
  } finally {
    await warp.evaluate((el, value) => el.setAttribute('scale', value), scale)
    await face.evaluate((el, value) => {
      el.style.filter = value
      el.style.removeProperty('visibility')
    }, filter)
    // Commit the restored filter before sending the next drag sample.
    await afterPaint(page)
  }
}

async function measure(shots) {
  const images = await Promise.all(shots.map(async data => {
    const img = new Image()
    img.src = 'data:image/png;base64,' + data
    await img.decode()
    const canvas = document.createElement('canvas')
    canvas.width = img.width
    canvas.height = img.height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0)
    return ctx.getImageData(0, 0, img.width, img.height)
  }))
  const { width: w, height: h, data: background } = images.pop()
  const core = images.map(() => ({ mass: 0, x: 0, y: 0, energy: 0 }))
  // Reuse the three samples. Allocating arrays per pixel just before a
  // drag can make the browser collect the screenshot analysis mid-gesture.
  const ink = [0, 0, 0]
  let gain = 0, loss = 0, left = 0, right = 0, changed = 0
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const dx = x + .5 - w / 2, dy = y + .5 - h / 2
    const arc = Math.abs(dx) - (w - h) / 2
    const depth = h / 2 - Math.hypot(Math.max(0, arc), dy)
    if (depth < 2) continue
    const i = (y * w + x) * 4
    // Subtract the bare glass. The highlight never contributes to ink.
    const edge = arc > 0 && depth <= 13
    if (!edge && (Math.abs(dx) > 17 || Math.abs(dy) > 9)) continue
    for (let n = 0; n < images.length; n++) {
      const { data } = images[n]
      ink[n] = Math.max(Math.abs(data[i] - background[i]), Math.abs(data[i+1] - background[i+1]),
        Math.abs(data[i+2] - background[i+2]))
    }
    if (edge) {
      const [bent, neutral, flat] = ink
      if (Math.abs(bent - flat) > 32) changed++
      if (Math.abs(bent - neutral) <= 32) continue
      if (bent > neutral) gain++
      else loss++
      if (dx < 0) left++
      else right++
    } else {
      for (let n = 0; n < core.length; n++) {
        const sample = core[n], weight = ink[n]
        sample.mass += weight
        sample.energy += weight * weight
        sample.x += dx * weight
        sample.y += dy * weight
      }
    }
  }
  return { core, left, right, gain, loss, changed }
}

// A filled alternate must never cut a moving outline in half. Verify
// both paths against the source and the rendered opacity of each path.
export async function dockIcons(face, resting) {
  const icons = await face.evaluate(el => {
    const sources = el.closest('nav').querySelectorAll('[data-vq-sample] svg')
    return [...el.querySelectorAll('.vq-nav-print svg')].map((svg, i) => {
      const outline = svg.querySelector('[data-outline-icon]')
      const solid = svg.querySelector('[data-solid-icon]')
      return {
        same: outline?.getAttribute('d') === sources[i].querySelector('path').getAttribute('d'),
        outline: Number(getComputedStyle(outline).opacity),
        solid: solid && Number(getComputedStyle(solid).opacity)
      }
    })
  })
  assert.equal(icons.length, 4)
  assert(icons.every(i => i.same && i.outline === Number(!resting || i.solid === null)))
  assert.deepEqual(icons.map(i => i.solid), [Number(resting), Number(resting), Number(resting), null])
}

export async function facePixels(page, card, glass, crossing) {
  const shots = await frames(page, glass.locator('.vq-nav-face'))
  const stats = await page.evaluate(measure, shots)
  const message = card + ' ' + JSON.stringify(stats)
  if (crossing) {
    // Real displacement moves ink both into and out of the sampled band.
    // A different tint or an animated specular rim alone cannot pass.
    const { left, right, gain, loss, changed } = stats
    // A mis-sized feImage used to displace almost exclusively the right cap in WebKit.
    assert(Math.min(left, right) >= .2 * Math.max(left, right), 'Asymmetric displacement ' + message)
    assert(left >= 4 && right >= 4 && gain >= 4 && loss >= 4 && changed >= 8, message)
  } else {
    const [bent, neutral, flat] = stats.core
    assert(flat.mass > 255 * 12, 'No central lettering ' + message)
    for (const reference of [neutral, flat]) {
      const offset = axis => bent[axis] / bent.mass - reference[axis] / reference.mass
      assert(Math.hypot(offset('x'), offset('y')) < 1.5, 'Center shifted ' + message)
      assert(Math.abs(bent.mass / reference.mass - 1) < .25, 'Ink coverage changed ' + message)
      assert(bent.energy / bent.mass > .65 * reference.energy / reference.mass, 'Soft center ' + message)
    }
  }
}
