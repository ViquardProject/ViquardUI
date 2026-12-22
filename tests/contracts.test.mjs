import test from 'node:test'
import assert from 'node:assert/strict'
import { checkEdge, checkDeps, inspectSource, checkGraph } from '../tools/boundaries.mjs'
import { browserBatches, browserPlan } from '../tools/browser-plan.mjs'

test('functional browser batches preserve coverage and isolate frame and clock checks', () => {
  const { suites } = browserPlan()
  for (const capacity of [1,4,8,16]) {
    const batches = browserBatches(suites,capacity)
    assert.deepEqual(batches.map(b=>b.length),capacity>=8 ? [2,1] : [1,1,1])
    assert.equal(new Set(batches.flat().map(r=>r.name)).size,3)
    for (const { name,files,concurrent,serial } of batches.flat()) {
      assert.deepEqual([...serial,...concurrent].sort(),files.slice().sort())
      if (capacity < 8 || name === 'webkit') assert.deepEqual(concurrent,[])
      for (const key of ['timing','fusion','menu-pull','pull','volume','pager','nav','nav-icon']) {
        assert(serial.includes(key+'.browser.mjs'))
      }
    }
  }
})

test('browser watchdog counts layouts and the single accessibility run', () => {
  const files = Array.from({length:43}, (_,i) => i+'.browser.mjs')
  const plan = browserPlan([...files,'accessibility.browser.mjs','helper.mjs'])
  assert.deepEqual(plan.suites.map(s=>[s.name,s.widths.length,s.files.length]),[
    ['chromium',4,44],['webkit',4,43],['firefox',4,43]
  ])
  assert.equal(plan.count,142)
  assert.equal(plan.seconds,568)
  assert.equal(browserPlan([]).seconds,480)
})

test('rejects optional engine, private and reversed imports', () => {
  assert.throws(() => checkEdge('core/test.ts', '../dom/index.js'))
  assert.throws(() => checkEdge('components/one.ts', '../glass/index.js'))
  assert.throws(() => checkEdge('components/one.ts', '../core/private.js'))
  assert.throws(() => checkEdge('components/one.ts', '../../apps/lab/basic.js'))
  assert.throws(() => checkEdge('core/test.ts', 'any-package'))
  checkEdge('components/one.ts', '../core/basic.js')
})

test('only registered development tools', () => {
  assert.throws(() => checkDeps({ dependencies: { extra: '1.0.0' } }))
  assert.throws(() => checkDeps({ devDependencies: { typescript: '*' } }))
  const registration = { runtime: {}, development: { tool: ['1.2.3', 'MIT', 'test only'] } }
  checkDeps({ devDependencies: { tool: '1.2.3' } }, registration)
  assert.throws(() => checkDeps({ devDependencies: { tool: '1.2.4' } }, registration))
  assert.throws(() => checkDeps({ devDependencies: { tool: '1.2.3', extra: '2.0.0' } }, registration))
  assert.throws(() => checkDeps({ optionalDependencies: { tool: '1.2.3' } }, registration))
})

test('only the optical entry can import the renderer', () => {
  const glass = '../../packages/glass/index.js'
  assert.equal(checkEdge('apps/lab/optical.ts', glass), 'packages/glass/index.ts')
  assert.throws(() => checkEdge('apps/lab/index.ts', glass))
  assert.throws(() => checkEdge('apps/lab/other.ts', './optical.js'))
  assert.throws(() => checkEdge('apps/lab/optical.ts', '../../packages/glass/internal.js'))
  assert.equal(checkEdge('apps/lab/preferences.ts', '../../spec/budgets.json'), 'spec/budgets.json')
  assert.throws(() => checkEdge('core/quality.ts', '../../spec/budgets.json'))
})

test('AST resolves type imports, re-exports, dynamic imports and escaped paths', () => {
  const inspect = text => inspectSource('packages/components/adjust.ts', text)
  for (const text of [
    "export * from '../glass/index.js'",
    "type T = import('../core/internal.js').T",
    "import type { S } from '../glass/index.js'",
    "const load = () => import('../tokens/../glass/index.js')",
    "import foo = require('../glass/index.js')",
    "const dep = require('third-party')",
    'const load = (name: string) => import(name)'
  ]) assert.throws(() => inspect(text), text)
  assert.deepEqual(inspect("export * from '../tokens/index.js'"), ['packages/tokens/index.ts'])
  assert.deepEqual(inspect("const msg = \"import('../glass/index.js')\""), [])
})

test('CSS imports resolve like module edges and cannot fetch external assets', () => {
  const inspect = text => inspectSource('components/nav.css', text)
  assert.deepEqual(inspect('@import "./nav/nav-layers.css";'), ['packages/components/nav/nav-layers.css'])
  assert.deepEqual(inspect('@import url("../tokens/theme.css");'), ['packages/tokens/theme.css'])
  assert.deepEqual(inspect('.vq-graphic { mask: url(#mark) }'), [])
  assert.throws(() => inspect('@import "../tokens/private.css";'))
  assert.throws(() => inspect('@import url("https://example.org/other.css");'))
  assert.throws(() => inspect('.vq-graphic { background-image: url(https://example.org/a.png) }'))
})

test('pure modules have no browser reads or implicit time', () => {
  for (const expression of ['window.innerWidth', 'globalThis.document', 'Date.now()', 'performance.now()', 'fetch(url)']) {
    assert.throws(() => inspectSource('core/one.ts', 'const x = ' + expression))
    assert.throws(() => inspectSource('tokens/index.ts', 'const x = ' + expression))
  }
  inspectSource('core/one.ts', 'const options = { window: 10 }; const size = options.window')
  inspectSource('dom/one.ts', 'function measure() { return window.innerWidth }')
})

test('length, diagnostics, empty catches and unsupported source are checked', () => {
  const inspect = text => inspectSource('components/nav.ts', text)
  assert.throws(() => inspect('function f() {\n' + '\n'.repeat(59) + '}'), /60 lines/)
  inspect('function f() {\n' + '\n'.repeat(58) + '}')
  assert.throws(() => inspect('\n'.repeat(351)), /350 lines/)
  assert.throws(() => inspect('let val: any'))
  assert.throws(() => inspect('try {} catch {}'))
  assert.throws(() => inspect('// @ts-nocheck'))
  assert.throws(() => inspectSource('components/other.jsx', ''))
})

test('the resolved graph rejects unavailable files and intra-package cycles', () => {
  checkGraph(new Map([['a', ['b']], ['b', []]]))
  assert.throws(() => checkGraph(new Map([['a', ['missing']]])), /Missing dependency/)
  assert.throws(() => checkGraph(new Map([['a', ['b']], ['b', ['a']]])), /Dependency cycle/)
})
