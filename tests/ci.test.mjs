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
  assert.equal(scene.scope, 'scene')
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
