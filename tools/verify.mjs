import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, statSync, writeFileSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'
import { browserPlan } from './browser-plan.mjs'

function digest() {
  const hash = createHash('sha256')
  const walk = path => {
    const item = statSync(path)
    if (item.isDirectory()) {
      for (const name of readdirSync(path).sort()) walk(join(path, name))
    } else {
      hash.update(JSON.stringify([path, item.mode, item.size]))
      hash.update(readFileSync(path))
    }
  }
  for (const path of ['README.md', 'viquard.config.json', 'package.json', 'pnpm-lock.yaml', 'tsconfig.json',
    'docs', 'assets', 'apps', 'packages', 'spec', 'tests', 'tools']) walk(path)
  return hash.digest('hex')
}

// Explicit full verification never inherits a worker selection.
delete process.env.VQ_WORKER
delete process.env.VQ_REPLAY
// Do not rerun dependent builds or tests after failure.
const browsers = browserPlan()
const sequence = [
  ['lint', [], 25], ['build', [], 40],
  // The handbook links to anchors and options in the generated gallery.
  ['spec:check', ['build'], 15], ['test', ['build'], 20],
  ['test:consumer', ['build'], 45], ['test:browser', ['test:consumer'], browsers.seconds],
  ['bench:local', ['test:consumer'], 220]
]
const before = digest()
const tasks = {}
console.log('Full local verification', before)
console.log('Browser checks including viewport layouts', browsers.count)
console.table(sequence.map(([task, dependencies, timeout]) => ({ task, dependencies, timeout })))
for (const [task, dependencies, timeout] of sequence) {
  if (dependencies.some(dep => tasks[dep].status !== 'pass')) {
    tasks[task] = { status: 'blocked' }
    continue
  }
  const start = performance.now()
  const { status, error } = spawnSync('pnpm', ['run', task], {
    stdio: 'inherit', timeout: timeout * 1000, shell: process.platform === 'win32'
  })
  if (error) console.error(error.message)
  tasks[task] = {
    status: !error && status === 0 ? 'pass' : 'fail',
    ms: Math.round(performance.now() - start),
    ...(error && { error: error.code ?? error.message })
  }
}
const after = digest()
const pass = before === after && Object.values(tasks).every(t => t.status === 'pass')
const html = tasks.build.status === 'pass'
  ? createHash('sha256').update(readFileSync('index.html')).digest('hex')
  : null
mkdirSync('artifacts', { recursive: true })
const summary = { before, after, html, node: process.version, tasks, pass, targetHardware: 'unmeasured' }
writeFileSync('artifacts/verification.json', JSON.stringify(summary, null, 2) + '\n')
console.table(tasks)
if (before !== after) console.error('Source snapshot changed during verification')
if (!pass) process.exitCode = 1
