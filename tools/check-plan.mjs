// Checks this handbook's Markdown conventions and traceability, never product results.
import assert from 'node:assert/strict'
import { readdirSync, readFileSync } from 'node:fs'
import { join, posix } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('../', import.meta.url))

export function loadPlan() {
  const files = new Map()
  function visit(path) {
    const items = readdirSync(join(root, path), { withFileTypes: true })
    for (const item of items) {
      const key = posix.join(path, item.name)
      if (item.isDirectory()) visit(key)
      if (item.isFile()) {
        const content = /\.(md|json)$/.test(key) ? readFileSync(join(root, key), 'utf8') : ''
        files.set(key, content)
      }
    }
  }
  visit('docs')
  visit('spec')
  for (const dir of ['packages', 'apps', 'tests', 'tools', 'assets']) visit(dir)
  for (const file of ['index.html', 'package.json', 'pnpm-lock.yaml', 'viquard.config.json', 'LICENSE']) {
    files.set(file, readFileSync(join(root, file), 'utf8'))
  }
  files.set('README.md', readFileSync(join(root, 'README.md'), 'utf8'))
  return files
}

const examples = {
  'control-variants': ['C01', 'C06', 'C15', 'C25'],
  'layer-variants': ['C14', 'C17', 'C19', 'C22', 'C23'],
  'feedback-variants': ['C27', 'C28', 'C29', 'C30'],
  'collection-variants': ['C31', 'C33', 'C34', 'C35', 'C36'],
}
const integrations = new Set(['C01', 'C15', 'C19', 'C25', 'C27', 'C30'])

const project = 'https://github.com/ViquardProject/ViquardUI'
const handbook = 'docs/README.md'

function checkMarkdown(path, body, files, version) {
  const links = new Set()
  let width = 0
  let fence = false
  for (const [index, line] of body.split('\n').entries()) {
    if (line.startsWith('```')) fence = !fence
    if (fence) continue
    if (line.startsWith('|')) {
      const cells = line.split('|').length
      assert(line.endsWith('|') && (!width || width === cells), path + ' table ' + (index + 1))
      width = cells
    } else {
      width = 0
    }
    for (const [, target] of line.matchAll(/\]\(([^)]+)\)/g)) {
      if (target.startsWith('https://')) {
        const url = new URL(target)
        if (url.hostname === 'github.com') {
          assert(target === project || target.startsWith(project + '/'), path + ' external repository ' + target)
          if (url.pathname.includes('/releases/download/')) {
            assert(target.startsWith(project + '/releases/download/v' + version + '/'), 'release asset ' + target)
          }
          if (url.pathname.includes('/blob/')) assert.match(url.pathname, /\/blob\/[a-f0-9]{40}\//, target)
        }
        continue
      }
      const [route, id] = target.split('#')
      const [file, query] = route.split('?')
      const key = file ? posix.join(posix.dirname(path), file) : path
      assert(files.has(key), path + ' missing ' + target)
      links.add(key)
      if (query) {
        assert.equal(key, 'index.html', path + ' query ' + query)
        for (const [name, value] of new URLSearchParams(query)) {
          const allowed = name === 'theme' ? ['light','dark'] : name === 'rail' ? ['0','1'] : name === 'glass' ? ['1'] :
            name === 'specimen' ? ['pull','glass'] : name === 'example' ? ['all', ...Object.values(examples).flat()] :
            name === 'picker' && id === 'C26' ? ['date','time','datetime','date-range','time-range','datetime-range'] :
            name === 'accent' ? Array.from(files.get(key).matchAll(/name="lab-color" value="([a-z]+)"/g), m => m[1]) : []
          assert(allowed.includes(value), path + ' query ' + query)
        }
      }
      if (id) {
        const anchor = key !== 'index.html' ? '<a id="' + id + '">' :
          /^C\d\d$/.test(id) ? '<article id="' + id + '"' : 'data-scene="' + id + '"'
        assert(files.get(key).includes(anchor), path + ' anchor ' + id)
      }
    }
  }
  assert(!fence, path + ' unclosed fence')
  return links
}

// An en dash between two identifiers means an inclusive ordered range.
function expand(text) {
  const result = []
  const pattern = /(?<![A-Za-z0-9])([CMSVD])(\d{1,2})(?:–([CMSVD])(\d{1,2}))?(?!\d)/g
  for (const [, kind, first, endKind, last = first] of text.matchAll(pattern)) {
    assert(!endKind || endKind === kind, 'cross-category range ' + first)
    assert(Number(first) <= Number(last), 'reversed range ' + first)
    for (let n = Number(first); n <= Number(last); n++) {
      result.push(kind + String(n).padStart(kind === 'D' ? 1 : 2, '0'))
    }
  }
  return result
}

function checkWork(delivery, ids) {
  const work = new Set()
  const covered = new Set()
  const owners = new Map([...ids].filter(id => id.startsWith('C')).sort().map(id => [id, []]))
  for (const row of delivery.split('\n').filter(line => line.startsWith('| WP'))) {
    const [wp, deps, feature, req, ac] = row.split('|').slice(1, 6).map(s => s.trim())
    assert(!work.has(wp), 'duplicate ' + wp)
    const index = String(work.size).padStart(2, '0')
    assert.equal(wp, 'WP' + index)
    // A release-wide sweep must not hide a missing implementation assignment.
    if (wp === 'WP09') {
      for (const id of ids) {
        if (!id.startsWith('D')) assert(covered.has(id), 'orphan before release ' + id)
      }
    }
    const prerequisites = deps === '无' ? [] : deps.split('、')
    for (const dep of prerequisites) assert(work.has(dep), wp + ' invalid prerequisite ' + dep)
    assert(index === '00' || prerequisites.length > 0, wp + ' disconnected')
    assert(feature.startsWith('F' + index + ' '), wp + ' function')
    assert(req.startsWith('REQ' + index + ' '), wp + ' requirement')
    assert(ac.startsWith('AC' + index + ' '), wp + ' acceptance')
    assert(expand(ac).length > 0, wp + ' no evidence')
    for (const id of expand(req + ' ' + ac)) {
      assert(ids.has(id), wp + ' unknown ' + id)
      covered.add(id)
    }
    if (wp < 'WP09') {
      for (const id of expand(req)) owners.get(id)?.push(wp)
    }
    work.add(wp)
  }
  for (const id of ids) assert(covered.has(id), 'orphan ' + id)
  assert.equal(work.size, 12)
  return { work: work.size, owners }
}

// Link the published inventory to the demo, implementation assignments and test files.
function checkCoverage(files, owners) {
  const ids = [...owners.keys()]
  const cards = [...files.get('index.html').matchAll(/<article id="(C\d\d)"/g)].map(m => m[1])
  assert.deepEqual(cards.sort(), ids, 'gallery coverage')
  const sources = files.get('docs/design/sources.md')
  const links = [...sources.matchAll(/\[(C\d\d)\]\(\.\.\/\.\.\/index\.html#(C\d\d)\)/g)]
  for (const [, id, anchor] of links) assert.equal(id, anchor, 'source link ' + id)
  assert.deepEqual(links.map(m => m[1]).sort(), ids, 'source coverage')
  const rows = files.get('docs/implementation.md').split('\n').filter(line => /^\| \[C\d\d\]/.test(line))
  assert.equal(rows.length, ids.length, 'inventory coverage')
  for (const [i, row] of rows.entries()) {
    const [, label, work, current, status, next, test] = row.split('|').map(s => s.trim())
    const id = ids[i]
    assert(label.startsWith('[' + id + '](../index.html#' + id + ') '), 'inventory link ' + id)
    assert(work && work === owners.get(id).join('、'), 'implementation assignments ' + id)
    const suite = Object.keys(examples).find(name => examples[name].includes(id))
    assert(current && next, 'acceptance ' + id)
    if (suite) {
      assert.equal(status, integrations.has(id) ? '已接入联动' : '已接入变体', 'example status ' + id)
      assert(current.includes('(../index.html?example=' + id + ')'), 'example link ' + id)
      assert(test.startsWith('[' + suite + ']'), 'example suite ' + id)
    } else assert(['补验证', '复测'].includes(status), 'follow-up ' + id)
    assert.match(test, /^\[([\w-]+)\]\(\.\.\/tests\/\1\.browser\.mjs\)$/, 'test entry ' + id)
  }
}

function checkBudgets(b, body) {
  assert.equal(b.status, 'proposed')
  const columns = ['liveBlurPx', 'opticalPx', 'maxScale', 'maxShapes',
    'gpuContexts', 'managedMiB', 'uploadKiB']
  for (const level of ['L0', 'L1', 'L2']) {
    const row = body.split('\n').filter(line => line.startsWith('| ' + level + ' |'))
    assert.equal(row.length, 1, level)
    const values = columns.map(col => b.tiers[level][col])
    assert(values.every(v => Number.isInteger(v) && v >= 0), level)
    assert.deepEqual(row[0].split('|').slice(2, -1).map(s => s.trim()), values.map(String), level)
  }
  assert(Object.values(b.tiers.L0).every(v => v === 0), 'L0 must not allocate')
  for (const [key, word] of Object.entries({
    baseCss: '基础 CSS', baseJs: 'JS', extraMotion: '增强动效增量', extraOptics: '局部光学增量',
  })) {
    assert(body.includes(word + ' ≤' + b.entryGzipKiB[key] + ' KiB'), key)
  }
  for (const key of ['repeatableHitchesMax', 'lostTerminalEventsMax', 'wrongFramesMax',
    'idleCallbacksMax', 'idleDrawsMax']) {
    assert.equal(b.frame[key], 0, key)
  }
  for (const [key, value] of Object.entries(b.sampling)) {
    assert(Number.isInteger(value) && value > 0, key)
  }
  for (const key of ['js', 'gap', 'eventToPresent']) {
    const p95 = b.frame[key + 'P95Periods']
    const p99 = b.frame[key + 'P99Periods']
    assert(p95 > 0 && p95 <= p99, key + ' quantiles')
    assert(body.includes('P95 ≤' + p95.toFixed(key === 'eventToPresent' ? 0 : 2) + 'T'), key)
    assert(body.includes('P99 ≤' + p99 + 'T'), key)
  }
  assert(b.controller.lateCount <= b.controller.windowFrames)
  assert(b.controller.lateRatio < b.controller.emergencyPeriods)
  assert(body.includes('漏帧比 ≤' + (100 * b.frame.missRatioMax) + '%'))
}

export function checkPlan(files) {
  const { version, stableVersion } = JSON.parse(files.get('package.json'))
  const readme = files.get('README.md')
  // Candidate packages must never replace a published tarball or point
  // download links at a tag that does not yet exist.
  const candidate = /^\d+\.\d+\.\d+-[a-z]+\.\d+$/.test(version)
  if (candidate) {
    assert.match(stableVersion ?? '', /^\d+\.\d+\.\d+$/, 'missing stable release')
    assert(readme.includes('`v' + version + '`'), 'README candidate version')
    assert(files.get('docs/usage.md').includes('viquard-ui-' + version + '.tgz'), 'candidate tarball')
  } else {
    assert.match(version, /^\d+\.\d+\.\d+$/)
    assert.equal(stableVersion, undefined, 'stable build must use its own version')
  }
  const published = stableVersion ?? version
  const release = '[v' + published + '](' + project + '/releases/tag/v' + published + ')'
  assert(readme.split('\n')[0].includes(release), 'README release version')
  assert.match(readme, /!\[[^\]]+\]\(docs\/images\/[^)]+\)/, 'README screenshot')
  const pages = new Map()
  const ids = new Set()
  for (const [path, body] of files) {
    if (!path.endsWith('.md')) continue
    pages.set(path, checkMarkdown(path, body, files, published))
    for (const [, id] of body.matchAll(/^\| ([CMSV]\d\d|D\d) /gm)) {
      assert(!ids.has(id), 'duplicate ' + id)
      ids.add(id)
    }
  }
  assert(pages.get('README.md').has(handbook), 'README handbook link')
  for (const path of pages.keys()) {
    if (path === 'README.md' || path === handbook) continue
    assert(pages.get(handbook).has(path), 'unlisted page ' + path)
  }
  const { work, owners } = checkWork(files.get('docs/delivery.md'), ids)
  checkCoverage(files, owners)
  checkBudgets(JSON.parse(files.get('spec/budgets.json')), files.get('docs/engineering/performance.md'))
  const totals = {}
  for (const [kind, count] of Object.entries({ C: 78, M: 11, S: 12, V: 6, D: 6 })) {
    totals[kind] = [...ids].filter(id => id.startsWith(kind)).length
    assert.equal(totals[kind], count, kind)
  }
  return { scope: 'planning_only', version, chapters: pages.size, work, ...totals }
}

if (import.meta.main) console.log(checkPlan(loadPlan()))
