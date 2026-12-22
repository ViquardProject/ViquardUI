import assert from 'node:assert/strict'
import { appendFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

// Standard Linux hosts exercise layout, semantics, navigation and package installation.
// Tests requiring a stable animation tier or frame sampling run on the author's graphics host.
const portable = new Set([
  'accessibility', 'adjust', 'base-rendering', 'basic', 'calendar', 'chips', 'consumer',
  'data', 'data-interactions', 'dock', 'gallery-nav', 'glass-polish', 'layers', 'menu-depth',
  'picker', 'sidebar', 'studio-document', 'studio-gallery', 'studio-project', 'studio-reuse',
  'studio-variants', 'union-actions'
])

export function distribute(workers) {
  const cloud = [], local = []
  for (const worker of workers) {
    if (worker.engine === 'pressure') {
      local.push(worker)
      continue
    }
    assert(['chromium','firefox','webkit'].includes(worker.engine) && worker.cases.length)
    for (const [jobs, onCloud] of [[cloud, true], [local, false]]) {
      const cases = worker.cases.filter(name => portable.has(name) === onCloud)
      if (!cases.length) continue
      let job = jobs.find(item => item.engine === worker.engine)
      if (!job) {
        job = { engine: worker.engine, shard: 1, cases: [] }
        jobs.push(job)
      }
      job.cases.push(...cases)
    }
  }
  for (const job of local) {
    if (cloud.some(item => item.engine === job.engine)) job.shard = 2
  }
  return { cloud, local }
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { MATRIX, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY } = process.env
  const { cloud, local } = distribute(JSON.parse(MATRIX).include)
  const summary = JSON.stringify({ cloud, local }, null, 2)
  console.log(summary)
  appendFileSync(GITHUB_OUTPUT, 'count=' + cloud.length + '\nlocal=' + local.length +
    '\nmatrix=' + JSON.stringify({ include: cloud }) + '\n')
  appendFileSync(GITHUB_STEP_SUMMARY, '\n### Execution hosts\n\n    ' + summary.replaceAll('\n', '\n    ') +
    (local.length ? '\n\nRun `pnpm verify:pr` on the reviewed PR branch to submit the rendering check.\n' : '\n'))
}
