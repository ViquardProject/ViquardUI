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
  for (const dir of ['packages', 'apps', 'tests', 'tools']) visit(dir)
  for (const file of ['index.html', 'package.json', 'pnpm-lock.yaml']) {
    files.set(file, readFileSync(join(root, file), 'utf8'))
  }
  files.set('README.md', readFileSync(join(root, 'README.md'), 'utf8'))
  return files
}

function checkMarkdown(path, body, files, projects) {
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
        if (url.hostname === 'github.com' && url.pathname.includes('/blob/')) {
          assert.match(url.pathname, /\/blob\/[a-f0-9]{40}\//, target)
          projects.add(url.pathname.split('/blob/')[0])
        }
        continue
      }
      const [route, id] = target.split('#')
      const [file, query] = route.split('?')
      const key = file ? posix.join(posix.dirname(path), file) : path
      assert(files.has(key), path + ' missing ' + target)
      if (query) {
        assert.equal(key, 'index.html', path + ' query ' + query)
        for (const [name, value] of new URLSearchParams(query)) {
          const allowed = name === 'theme' ? ['light','dark'] : name === 'rail' ? ['0','1'] : name === 'glass' ? ['1'] :
            name === 'specimen' ? ['pull'] :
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
    work.add(wp)
  }
  for (const id of ids) assert(covered.has(id), 'orphan ' + id)
  assert.equal(work.size, 12)
  return work.size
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
  const projects = new Set()
  const ids = new Set()
  let chapters = 0
  for (const [path, body] of files) {
    if (!path.endsWith('.md')) continue
    if (path !== 'README.md') assert(files.get('README.md').includes('(' + path + ')'), path)
    checkMarkdown(path, body, files, projects)
    for (const [, id] of body.matchAll(/^\| ([CMSV]\d\d|D\d) /gm)) {
      assert(!ids.has(id), 'duplicate ' + id)
      ids.add(id)
    }
    chapters++
  }
  const work = checkWork(files.get('docs/delivery.md'), ids)
  checkBudgets(JSON.parse(files.get('spec/budgets.json')), files.get('docs/engineering/performance.md'))
  const totals = {}
  for (const [kind, count] of Object.entries({ C: 37, M: 11, S: 12, V: 6, D: 6 })) {
    totals[kind] = [...ids].filter(id => id.startsWith(kind)).length
    assert.equal(totals[kind], count, kind)
  }
  assert.equal(projects.size, 10)
  return { scope: 'planning_only', chapters, projects: projects.size, work, ...totals }
}

if (import.meta.main) console.log(checkPlan(loadPlan()))
