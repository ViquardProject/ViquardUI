import assert from 'node:assert/strict'

export async function pickerHeader(panel, expected) {
  const result = await panel.evaluate(node => {
    const midpoint = el => {
      const rect = el.getBoundingClientRect()
      return rect.x + rect.width / 2
    }
    const icons = Array.from(node.querySelectorAll('[data-safe],[data-expand]'))
      .filter(el => el.offsetWidth).map(el => {
        const css = getComputedStyle(el)
        const icon = el.querySelector('svg')
        return {
          target: Math.min(el.offsetWidth, el.offsetHeight),
          glyph: icon.getBoundingClientRect().width,
          plate: [css.backgroundColor, css.backgroundImage, css.boxShadow,
            getComputedStyle(el,'::before').content, getComputedStyle(el,'::after').content]
        }
      })
    return { offset: midpoint(node.querySelector('h3')) - midpoint(node), icons }
  })
  assert(Math.abs(result.offset) < 1, 'The title stays centred with or without the expand button')
  assert.equal(result.icons.length, expected)
  for (const { target, glyph, plate } of result.icons) {
    assert(target >= 44 && glyph >= 15 && glyph <= 22, JSON.stringify({target, glyph}))
    assert.deepEqual(plate, ['rgba(0, 0, 0, 0)', 'none', 'none', 'none', 'none'])
  }
}
