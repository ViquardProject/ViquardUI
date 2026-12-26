import test from 'node:test'
import assert from 'node:assert/strict'
import { branch, plan } from '../.github/ci/plan.mjs'
import { browserPlan } from '../tools/browser-plan.mjs'

const { cases, suites } = browserPlan()
const groups = cases.map(file => file.split('.')[0])
const select = (...paths) => plan(paths, groups)

test('task branches and automated updates have distinct namespaces', () => {
  for (const good of ['main','fix/picker-23','ci/verify-ui','dependabot/npm_and_yarn/playwright-1.2.3']) {
    assert(branch.test(good))
  }
  for (const bad of ['codex/foo','claude/foo','foo','feat/A','fix/a/b','feat/-item','perf/foo_1']) {
    assert(!branch.test(bad))
  }
})

test('docs and unit changes do not require a browser', () => {
  assert.deepEqual(select('docs/verification.md','README.md'), { scope: 'docs', workers: [] })
  assert.deepEqual(select('tests/runtime.test.mjs'), { scope: 'unit', workers: [] })
  assert.throws(() => select())
})

test('targeted checks combine, deduplicate and respect engine support', () => {
  const a11y = select('tests/accessibility.browser.mjs')
  assert.deepEqual(a11y.workers.map(w => w.engine), ['chromium'])
  const scene = select('apps/lab/studio-doc-model.ts','index.html','tests/volume.browser.mjs')
  assert.equal(scene.scope, 'affected')
  assert.equal(scene.workers.length, 3)
  for (const worker of scene.workers) {
    for (const name of ['studio-document','studio-gallery','volume','mobile']) assert(worker.cases.includes(name))
    assert.equal(worker.cases.length, new Set(worker.cases).size)
  }
})

test('deletions, shared inputs, policy and unknown changes expand to the whole matrix exactly once', () => {
  for (const file of ['tests/removed.browser.mjs','pnpm-lock.yaml','packages/tokens/theme.css',
    '.github/ci/plan.mjs','index.html','tests/motion-setup.mjs','unknown','tools/build.mjs']) {
    const { scope, workers } = select(file, 'README.md', 'tests/nav.browser.mjs')
    assert.equal(scope, 'full')
    assert.equal(workers.filter(w => w.engine === 'pressure').length, 1)
    for (const suite of suites) {
      const shards = workers.filter(w => w.engine === suite.name)
      assert.equal(shards.filter(w => w.shard === 1).length, 1)
      assert.deepEqual(shards.flatMap(w => w.cases).sort(), suite.files.map(f => f.split('.')[0]).sort())
    }
  }
})

test('scenes and component leaves cover their cross-consumers', () => {
  for (const [path, expected] of [
    ['apps/lab/studio-music.ts', ['studio-music', 'studio-document', 'scroll-glass']],
    ['apps/lab/studio-var-view.ts', ['studio-music', 'studio-var-glass']],
    ['packages/components/basic/stepper.ts', ['basic', 'studio-document', 'studio-variants', 'control-variants']],
    ['packages/components/data/data-calendar-grid.ts', ['calendar', 'continuity', 'data']],
    ['packages/components/data/data-pager.ts', ['pager', 'lettering', 'feedback']],
    ['packages/components/data/data-drag.ts', ['data', 'scroll-refraction', 'collection-variants']],
    ['packages/components/nav/nav-union-surface.ts', ['fusion', 'union', 'union-actions']]
  ]) {
    const { scope, workers } = select(path, 'index.html')
    assert.equal(scope, 'affected')
    assert.equal(workers.length, 3)
    for (const worker of workers) {
      for (const name of [...expected, 'mobile']) assert(worker.cases.includes(name), path + ': ' + name)
    }
  }
})

import { distribute } from '../.github/ci/distribute.mjs'

test('cloud and graphics host partition the entire plan without gaps or duplicate layouts', () => {
  for (const file of ['README.md', 'tools/build.mjs', 'tests/volume.browser.mjs',
    'tests/accessibility.browser.mjs', 'apps/lab/studio-music.ts']) {
    const { workers } = select(file)
    const { cloud, local } = distribute(workers)
    const inventory = list => list.flatMap(({engine, cases, shard}) =>
      [...(shard === 1 ? ['layout'] : []), ...cases].map(name => engine + '/' + name)).sort()
    assert.deepEqual(inventory([...cloud, ...local]), inventory(workers))
    const sensitive = ['timing', 'data', 'glass-polish', 'consumer', 'mobile']
    assert(!cloud.some(w => w.engine === 'pressure' || sensitive.some(name => w.cases.includes(name))))
  }
})
