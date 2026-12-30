import assert from 'node:assert/strict'

// Inspect the nodes that paint labels. Nested headings, selected cells and
// native buttons can override the weight and shadow inherited from a panel.
export async function regularText(container) {
  const { checked, failures } = await container.evaluate(root => {
    let checked = 0
    const failures = []
    for (const el of root.querySelectorAll('*')) {
      if (!el.matches('input,textarea,select') &&
        !Array.from(el.childNodes).some(n => n.nodeType === Node.TEXT_NODE && n.data.trim())) continue
      if (!el.getClientRects().length) continue
      const css = getComputedStyle(el)
      if (css.visibility !== 'visible') continue
      checked++
      if (css.fontWeight !== '400' || css.textShadow !== 'none' || css.filter.includes('drop-shadow(')) {
        failures.push([el.closest('.lab-card')?.id, el.localName, el.textContent.trim().slice(0,20),
          css.fontWeight, css.textShadow, css.filter])
      }
    }
    return { checked, failures: failures.slice(0,12) }
  })
  assert(checked > 0, 'Expected visible labels')
  assert.deepEqual(failures, [], 'UI text should use regular weight without a halo')
}
