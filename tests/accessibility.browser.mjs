import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
const require = createRequire(import.meta.url)

export async function check(page) {
  if (page.context().browser().browserType().name() !== 'chromium') return
  await page.addScriptTag({ path: require.resolve('axe-core/axe.min.js') })
  const findings = []
  for (const theme of ['light', 'dark']) {
    if (theme === 'dark') await page.locator('#lab-theme').click()
    const violations = await page.evaluate(async () => {
      const scan = await window.axe.run(document, {
        runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] }
      })
      return scan.violations.map(v => [v.id, v.nodes.map(n => [n.target, n.failureSummary])])
    })
    if (violations.length) findings.push([theme, violations])
  }
  if (findings.length) console.log(JSON.stringify(findings).slice(0, 3500))
  assert.equal(findings.length, 0, 'Automated accessibility scan')
}
