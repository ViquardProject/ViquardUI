import assert from 'node:assert/strict'

// Wait past both the old 100 + 100 ms removal and the layout animation.
// A surviving DOM node alone is insufficient. Its bitmap must remain visible,
// contain ink and stop receiving draw calls when the geometry settles.
export async function retained(layer) {
  const page = layer.page()
  await page.waitForTimeout(450)
  assert(await layer.isVisible(), 'Missing resting projection at ' + layer)
  const result = await layer.evaluate(async canvas => {
    const ctx = canvas.getContext('2d')
    let writes = 0, alpha = 1
    for (let n = canvas; n; n = n.parentElement) alpha *= Number(getComputedStyle(n).opacity)
    const bitmap = () => ctx.getImageData(0,0,canvas.width,canvas.height).data
    const before = bitmap()
    const clear = ctx.clearRect
    ctx.clearRect = function(...args) {
      writes++
      return clear.apply(this,args)
    }
    try {
      await new Promise(resolve => setTimeout(resolve,180))
      const after = bitmap()
      return { visible:canvas.isConnected && alpha > .1, writes,
        ink:before.some((value,i) => i%4 === 3 && value > 4),
        same:before.length === after.length && before.every((v,i) => v === after[i]) }
    } finally {
      delete ctx.clearRect
    }
  })
  assert.deepEqual(result,{visible:true,writes:0,ink:true,same:true},'Idle glass must be visible, stable and silent at ' + layer)
}
