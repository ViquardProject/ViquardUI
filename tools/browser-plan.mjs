import { readdirSync } from 'node:fs'

const widths = [1440, 390, 320, 960]
const engines = ['chromium', 'webkit', 'firefox']
const isolated = new Set(['timing','nav','nav-icon','pager','pull','menu-pull','fusion','volume',
  'control-variants','layer-variants','feedback-variants','collection-variants']
  .map(group => group + '.browser.mjs'))

// Keep cold starts, real frame sampling and virtual clocks out of the
// concurrent phase. WebKit's active-window and focus checks run on their own.
export function browserBatches(plans, parallelism) {
  const batches = parallelism >= 8
    ? [plans.filter(p=>p.name !== 'webkit'), plans.filter(p=>p.name === 'webkit')]
    : plans.map(p=>[p])
  return batches.filter(batch=>batch.length).map(batch=>batch.map(plan=>({
    ...plan,
    concurrent: batch.length === 1 ? [] : plan.files.filter(f=>!isolated.has(f)),
    serial: batch.length === 1 ? plan.files : plan.files.filter(f=>isolated.has(f))
  })))
}

// Count the same fresh pages that browser.mjs runs. Layout checks also
// load the gallery. Only Chromium runs the automated accessibility scan.
export function browserPlan(names = readdirSync('tests')) {
  const cases = names.filter(name => name.endsWith('.browser.mjs'))
  const suites = engines.map(name => ({
    name, widths,
    files: cases.filter(file => name === 'chromium' || file !== 'accessibility.browser.mjs')
  }))
  const count = suites.reduce((n, suite) => n + suite.widths.length + suite.files.length, 0)
  // Preserve the existing floor and four seconds per invocation in the
  // aggregate watchdog. Individual action and frame limits are separate.
  return { cases, suites, count, seconds: Math.max(480, count * 4) }
}
