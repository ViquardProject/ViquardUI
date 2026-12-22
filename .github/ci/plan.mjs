import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { appendFileSync, readdirSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export const branch = new RegExp('^(main|(feat|fix|docs|refactor|perf|test|build|ci|chore|release|revert)/[a-z0-9]+(-[a-z0-9]+)*|dependabot/(npm_and_yarn|github_actions)/[a-zA-Z0-9._/-]+)$')
const engines = ['chromium', 'firefox', 'webkit']
const group = /^tests\/([a-z0-9-]+)\.browser\.mjs$/
const scenes = {
  document: ['doc-model', 'doc-panel', 'doc-templates', 'document'],
  project: ['proj-editor', 'proj-layout', 'proj-model', 'project'],
  music: ['audio', 'music-controls', 'music'],
  variants: ['var-glass', 'var-view', 'variants']
}
const sharedSceneChecks = ['studio-reuse', 'studio-gallery', 'gallery-nav', 'mobile', 'accessibility']
// Explicit leaf modules only. Shared styles, entry points and new files stay full.
const leaves = [
  [/^data\/data-calendar(-grid|-motion)?$/, 'calendar contact continuity data-interactions data'],
  [/^data\/data-pager$/, 'basic data feedback lettering pager'],
  [/^data\/data-drag$/, 'contact data field-motion scroll-refraction data-interactions'],
  [/^basic\/stepper$/, 'base-rendering basic pull studio-document studio-reuse studio-variants'],
  [/^nav\/nav-union(-glass|-surface)?$/, 'base-rendering feedback fusion menu-pull union-actions union']
]

export function plan(paths, groups) {
  assert(paths.length && groups.length, 'Empty diff or browser inventory')
  const cases = new Set()
  let full = false
  let build = false
  let product = false
  for (const file of paths) {
    if (/^(README\.md|docs\/.+\.md|\.github\/pull_request_template\.md)$/.test(file)) continue
    build = true
    if (/^tests\/[a-z0-9-]+\.test\.mjs$/.test(file)) continue
    const test = group.exec(file)?.[1]
    if (test && groups.includes(test)) {
      cases.add(test)
      continue
    }
    if (file === 'index.html') continue // Compared byte-for-byte with the build.
    const scene = Object.keys(scenes).find(key =>
      scenes[key].some(stem => file === 'apps/lab/studio-' + stem + '.ts'))
    if (scene) {
      product = true
      for (const name of [...sharedSceneChecks, 'studio-' + scene]) cases.add(name)
      if (scene === 'variants') {
        cases.add('studio-var-glass')
        cases.add('studio-music')
      }
      if (scene === 'music') {
        cases.add('scroll-glass')
        cases.add('studio-document')
      }
      continue
    }
    const component = /^packages\/components\/([a-z-]+\/[a-z-]+)\.ts$/.exec(file)?.[1]
    const leaf = component && leaves.find(([pattern]) => pattern.test(component))
    if (leaf) {
      product = true
      for (const name of ['accessibility', 'mobile', ...leaf[1].split(' ')]) cases.add(name)
      continue
    }
    full = true
  }
  if (paths.includes('index.html') && !product) full = true
  if ([...cases].some(name => !groups.includes(name))) full = true
  const selected = full ? groups : [...cases].sort()
  const workers = []
  for (const engine of engines) {
    const files = selected.filter(name => engine === 'chromium' || name !== 'accessibility')
    if (!files.length) continue
    const count = files.length >= 24 ? 2 : 1
    for (let i = 0; i < count; i++) {
      // A fresh context per case. Run the four layout probes once per engine.
      workers.push({ engine, shard: i + 1, cases: files.filter((_, j) => j % count === i) })
    }
  }
  if (full) workers.push({ engine: 'pressure', shard: 1, cases: [] })
  if (full || cases.size) assert(workers.length > 0, 'Empty browser selection')
  return { scope: full ? 'full' : product ? 'affected' : cases.size ? 'browser' : build ? 'unit' : 'docs', workers }
}

function git(...args) {
  return execFileSync('git', args, { encoding: 'utf8' }).trimEnd()
}

export function changed(base, head) {
  assert.match(base, /^[0-9a-f]{40}$/)
  assert.match(head, /^[0-9a-f]{40}$/)
  return git('diff', '--no-renames', '--name-only', '-z', base, head, '--').split('\0').filter(Boolean)
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { BASE, GITHUB_SHA, GITHUB_OUTPUT, GITHUB_STEP_SUMMARY, GITHUB_HEAD_REF, PR_HEAD } = process.env
  const head = git('rev-parse', 'HEAD')
  if (GITHUB_OUTPUT) {
    assert.equal(head, GITHUB_SHA)
    assert.equal(git('rev-parse', 'HEAD^1'), BASE)
    assert.equal(git('rev-parse', 'HEAD^2'), PR_HEAD)
    assert(GITHUB_HEAD_REF !== 'main' && branch.test(GITHUB_HEAD_REF), 'Expected type/task-name')
  }
  const base = BASE || git('rev-parse', '--verify', process.argv[2] || 'origin/main')
  const paths = changed(base, head)
  const groups = readdirSync('tests').filter(f => f.endsWith('.browser.mjs')).sort().map(f => {
    const name = group.exec('tests/' + f)?.[1]
    assert(name, 'Invalid browser filename ' + f)
    return name
  })
  const { scope, workers } = plan(paths, groups)
  const report = JSON.stringify({ base, head, scope, paths, workers }, null, 2)
  console.log(report)
  if (GITHUB_OUTPUT) {
    appendFileSync(GITHUB_OUTPUT, 'scope=' + scope + '\ncount=' + workers.length +
      '\nmatrix=' + JSON.stringify({ include: workers }) + '\n')
    appendFileSync(GITHUB_STEP_SUMMARY, '### ViquardUI · ' + scope + '\n\n    ' +
      report.replaceAll('\n', '\n    ') + '\n')
  }
}
