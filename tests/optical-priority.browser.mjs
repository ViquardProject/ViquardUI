import assert from 'node:assert/strict'

// Reflow only the control, with the pointer motionless. A stale extent can
// leave the refracted rail at its old size even though the canvas follows CSS.
async function heldReflow(thumb) {
  const result = await thumb.evaluate(async el => {
    const path = el.closest('.vq-adjust-path')
    const gl = el.querySelector('canvas').getContext('webgl2')
    const extent = gl.getUniformLocation(gl.getParameter(gl.CURRENT_PROGRAM),'extent')
    function span() {
      const [left,right] = gl.getUniform(gl.getParameter(gl.CURRENT_PROGRAM),extent)
      return { rail:path.getBoundingClientRect().width, optical:right-left }
    }
    // A Promise continuation can run inside ResizeObserver delivery in WebKit.
    // Cross a task boundary before reading or restoring the same path. The
    // test clock is paused, so use a message instead of a timer or rAF.
    function resize(right) {
      return new Promise(resolve => {
        const { port1, port2 } = new MessageChannel()
        port1.onmessage = () => {
          port1.close()
          port2.close()
          resolve(span())
        }
        const observer = new ResizeObserver(() => {
          observer.disconnect()
          port2.postMessage(null)
        })
        observer.observe(path)
        path.style.right = right
      })
    }
    const before = span()
    const old = path.style.right
    const after = await resize(parseFloat(getComputedStyle(path).right) + 28 + 'px')
    const restored = await resize(old)
    return { before, after, restored }
  })
  const { before, after, restored } = result
  const width = before.rail-after.rail
  assert(width > 20)
  assert(Math.abs(width-(before.optical-after.optical)) < .1, 'stationary L2 lens must follow its resized path')
  assert(Math.abs(restored.rail-before.rail) < .1 && Math.abs(restored.optical-before.optical) < .1,
    'stationary L2 lens must follow its restored path')
}

// Long gaps between successive reported pointer positions. Only the
// scheduler's clock is controlled. The input, monitor and lens are real.
async function pressure(page,hold,light=false) {
  const thumb=page.locator('#C04 .vq-adjust-thumb')
  await thumb.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}))
  await page.clock.runFor(420)
  const b=await thumb.boundingBox()
  const x=b.x+b.width/2, y=b.y+b.height/2
  await page.mouse.move(x,y)
  await page.mouse.down()
  await page.clock.runFor(500)
  const original=await thumb.evaluate(el=>{
    const canvas=el.startCanvas=el.querySelector('canvas')
    return canvas && [canvas.width,canvas.height]
  })
  for(let n=0;n<9;n++){
    await page.mouse.move(x-6*(n+1),y)
    await page.clock.fastForward(125)
  }
  const result=await thumb.evaluate(el=>{
    const d=document.documentElement.dataset
    const target=el.querySelector('canvas')
    const gl=target?.getContext('webgl2')
    return {tier:d.tier,budget:d.opticsBudget,steady:target===el.startCanvas && !!gl && !gl.isContextLost(),
      size:gl && [gl.drawingBufferWidth,gl.drawingBufferHeight]}
  })
  if(hold){
    assert.equal(result.tier,'L2')
    assert.equal(result.budget,undefined)
    assert(result.steady,'A long frame must not replace the WebGL canvas')
    assert.deepEqual(result.size,original,'The active lens must retain its original sampling density')
    assert(original[0]>=Math.floor(62*1.6) && original[1]>=Math.floor(41*1.6),'Expected the full rail backing')
  } else if(light) {
    assert.equal(result.tier,'L1','A pressure warning must not interrupt a held L1 slider')
  } else {
    assert.notEqual(result.tier,'L2')
    assert.equal(result.budget,undefined)
  }
  await page.mouse.up()
  await page.clock.runFor(920)
  assert.equal(await thumb.locator('canvas').count(),0)
  if (hold) {
    // Reacquire before the old six-second pressure window would expire.
    // A stable tier alone cannot reveal a smaller next backing store.
    const box=await thumb.boundingBox()
    await page.mouse.move(box.x+box.width/2,box.y+box.height/2)
    await page.mouse.down()
    await page.clock.runFor(420)
    const next=await thumb.evaluate(el=>{
      const gl=el.querySelector('canvas')?.getContext('webgl2')
      return gl && [gl.drawingBufferWidth,gl.drawingBufferHeight]
    })
    assert.deepEqual(next,original,'The next grab must not inherit a smaller backing')
    await heldReflow(thumb)
    await page.mouse.up()
    await page.clock.runFor(920)
    assert.equal(await thumb.locator('canvas').count(),0)
  }
}

export async function check(page){
  const epoch=Date.now()
  await page.clock.install({time:new Date(epoch)})
  await page.clock.pauseAt(new Date(epoch+3000))
  const url=new URL(page.url())
  url.searchParams.set('glass','1')
  await page.goto(url.href)
  await page.clock.runFor(1000)
  const root=page.locator('html')
  const pin=page.locator('#lab-hold-optics')
  assert(await pin.isChecked())
  if (await root.getAttribute('data-tier')!=='L2') {
    assert.match(await page.locator('#lab-state').textContent(),/不可用|辅助显示/)
    return
  }
  await pressure(page,true)
  await page.clock.fastForward(6500)
  assert.equal(await root.getAttribute('data-optics-budget'),null)
  assert.equal(await root.getAttribute('data-tier'),'L2')
  await page.locator('[data-grade=L1]').evaluate(el=>el.click())
  await page.clock.runFor(640)
  await pressure(page,false,true)
  assert.equal(await root.getAttribute('data-tier'),'L1','held glass must also survive the quiet period after release')
  await page.locator('[data-grade=L2]').evaluate(el=>el.click())
  await page.clock.runFor(640)
  await pin.evaluate(el=>el.click())
  await pressure(page,false)
  await page.locator('[data-grade=L1]').evaluate(el=>el.click())
  await page.clock.runFor(640)
  await pressure(page,false,true)
  await page.locator('[data-grade=L2]').evaluate(el=>el.click())
  await page.clock.runFor(630)
  assert.equal(await root.getAttribute('data-tier'),'L2')
}
