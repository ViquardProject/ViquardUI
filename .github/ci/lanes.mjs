// Reviewed full replays only. No status token is available to these runners.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { gzipSync, gunzipSync } from 'node:zlib'
import limits from '../../spec/budgets.json' with { type: 'json' }

export const browserLimit = 660000
export const pressureLimit = 220000
export const engines = ['chromium', 'firefox', 'webkit', 'pressure']
export const workflow = '.github/workflows/reviewed-render.yml'

export function checkPages({ engine, cases, shard }, log) {
  const expected = cases.map(name => engine + ' ' + name + '.browser.mjs')
  if (shard === 1) for (const width of [1440, 390, 320, 960]) expected.push(engine + '-' + width)
  const passed = log.split('\n').filter(line => line.startsWith('PASS ')).map(line => {
    const match = /^PASS (.+) \d+ ms$/.exec(line)
    assert(match, 'Malformed result ' + line)
    return match[1]
  })
  assert(expected.length && !/^FAIL /m.test(log))
  assert.deepEqual(passed.sort(), expected.sort(), 'Missing, duplicate or unexpected page')
}

export function checkPressure(report, gallery) {
  assert.equal(report.webgl, false)
  assert.equal(report.cpuSlowdown, 4)
  assert.deepEqual(report.cases.map(c => c.path), ['dist/native.html','dist/base.html','index.html','index.html'])
  const digest = createHash('sha256').update(gallery).digest('hex')
  for (const c of report.cases.slice(2)) assert.equal(c.sha256, digest)
  assert.equal(report.idle.seconds, limits.sampling.idleSeconds)
  assert.equal(report.idle.callbacks, 0)
  assert.equal(report.idle.canvasDraws, 0)
  const keys = ['segments','toggle','dock','toggle3x','segments3x','dock3x']
  for (const { samples, gaps } of [...report.cases, ...keys.map(key => report[key])]) {
    assert(Array.isArray(gaps) && gaps.length > 0)
    assert.equal(samples, gaps.length)
    assert(gaps.every(ms => Number.isFinite(ms) && ms >= 0))
  }
}

// The runner publishes the exact report through the Checks API as well as
// the retained archive. This keeps verification on api.github.com even
// when an external storage redirect is unavailable to the reviewer.
const reportTitle = 'ViquardUI pressure v1'
export function pressureNotice(bytes) {
  const payload = gzipSync(bytes).toString('base64')
  assert(payload.length < 60000, 'Pressure report exceeds the Checks message size')
  return { title: reportTitle, message: payload }
}

export function pressureBytes(annotations) {
  const notes = annotations.filter(row => row.title === reportTitle)
  assert.equal(notes.length, 1, 'Missing or duplicate pressure report')
  const [note] = notes
  assert.equal(note.annotation_level, 'notice')
  const compressed = Buffer.from(note.message, 'base64')
  assert.equal(compressed.toString('base64'), note.message, 'Malformed report encoding')
  return gunzipSync(compressed, { maxOutputLength: 1024 * 1024 })
}

// Actions usually reports whole seconds. A finish stamped 12:00:00Z
// can be as late as 12:00:00.999Z at the millisecond resolution of our limits.
function latestFinish(stamp) {
  const digits = /\.(\d+)Z$/.exec(stamp)?.[1].length ?? 0
  return Date.parse(stamp) + 10 ** Math.max(0, 3 - digits) - 1
}

// Trust only GitHub's record of the reviewed workflow at this exact commit.
// Use the steps' outer bounds so setup is excluded but launch, shutdown and
// staggered starts all consume the same wall-clock allowance as local replay.
export function checkRun(run, jobs, { repo, head, base, number }) {
  assert(Number.isSafeInteger(run.run_attempt) && run.run_attempt > 0)
  assert.equal(run.repository.full_name, repo)
  assert.equal(run.head_repository.full_name, repo)
  assert.equal(run.path, workflow)
  assert.equal(run.event, 'push')
  assert.equal(run.head_sha, head)
  assert.equal(run.head_branch, 'ci/render-reviewed-' + number + '-' + base)
  assert.equal(run.conclusion, 'success')
  assert.deepEqual(jobs.map(job => job.name).sort(), engines.map(e => 'Replay ' + e).sort())
  const starts = [], finishes = []
  for (const job of jobs) {
    assert.equal(job.run_id, run.id)
    assert.equal(job.run_attempt, run.run_attempt)
    assert.equal(job.head_sha, head)
    assert.equal(job.conclusion, 'success')
    const steps = job.steps.filter(step => step.name === 'Run assigned checks')
    assert.equal(steps.length, 1)
    const [step] = steps
    assert.equal(step.conclusion, 'success')
    const start = Date.parse(step.started_at), end = Date.parse(step.completed_at)
    assert(end > start && start >= Date.parse(job.started_at) && end <= Date.parse(job.completed_at))
    if (job.name === 'Replay pressure') {
      assert(latestFinish(step.completed_at) - start <= pressureLimit)
    } else {
      starts.push(start)
      finishes.push(latestFinish(step.completed_at))
    }
  }
  const elapsed = Math.max(...finishes) - Math.min(...starts)
  assert(elapsed <= browserLimit, 'Combined browser replay exceeded 660 seconds: ' + elapsed + ' ms')
  return elapsed
}

// The first pass is always the entire reviewed plan. Require two more
// independent cold launches for the affected interactions. Failed pages
// cannot be replaced by later results, even on a new browser process.
export function replayRounds(assignment) {
  const focus = ['collection-variants','platform','timing']
  const cases = assignment.cases.filter(name => focus.includes(name))
  const rounds = [assignment]
  if (cases.length) for (let i=0; i<2; i++) rounds.push({ ...assignment, shard:2, cases })
  return rounds
}

function replay(assignment, env) {
  const deadline = performance.now() + browserLimit
  for (const [index, round] of replayRounds(assignment).entries()) {
    const timeout = Math.floor(deadline - performance.now())
    assert(timeout > 0, 'Browser replay exceeded 660 seconds')
    console.log('Required browser pass', index+1, round.engine, round.cases.length, 'groups')
    env.VQ_REPLAY = JSON.stringify([round])
    let log
    try {
      log = execFileSync(process.execPath, ['tools/browser.mjs'], {
        env, stdio: ['ignore', 'pipe', 'inherit'], encoding: 'utf8', timeout
      })
    } catch (error) {
      if (error.stdout) process.stdout.write(error.stdout)
      throw error
    }
    process.stdout.write(log)
    checkPages(round, log)
  }
}

if (import.meta.main) {
  const { ENGINE, GITHUB_REF_NAME, GITHUB_SHA, GITHUB_EVENT_NAME } = process.env
  assert(engines.includes(ENGINE) && !process.env.VQ_REPLAY && !process.env.VQ_WORKER)
  assert.equal(GITHUB_EVENT_NAME, 'push')
  const [, base] = /^ci\/render-reviewed-[1-9]\d*-([a-f0-9]{40})$/.exec(GITHUB_REF_NAME) || []
  assert(base)
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trim()
  assert.equal(git('rev-parse', 'HEAD'), GITHUB_SHA)
  assert.equal(git('merge-base', base, GITHUB_SHA), base)
  const { reviewedPlan } = await import('./reviewed-plan.mjs')
  const local = await reviewedPlan(base, GITHUB_SHA)
  assert.deepEqual(local.map(w => w.engine).sort(), [...engines].sort())
  const assignment = local.find(w => w.engine === ENGINE)
  const env = { ...process.env }
  for (const key of Object.keys(env)) if (/^(GH_|GITHUB_|npm_config_|NODE_AUTH_TOKEN|NPM_TOKEN)/i.test(key)) delete env[key]
  if (ENGINE === 'pressure') {
    execFileSync(process.execPath, ['tools/performance.mjs'], { env, stdio: 'inherit', timeout: pressureLimit })
    const bytes = readFileSync('artifacts/pressure.json')
    checkPressure(JSON.parse(bytes), readFileSync('index.html'))
    const { title, message } = pressureNotice(bytes)
    console.log(`::notice title=${title}::${message}`)
  } else replay(assignment,env)
}
