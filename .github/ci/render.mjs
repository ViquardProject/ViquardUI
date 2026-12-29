// Run only from a reviewed checkout. Never pull or run another author's code unattended.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { reviewedPlan } from './reviewed-plan.mjs'
import { browserLimit, pressureLimit, checkRun, checkPressure, pressureBytes, replayRounds, engines } from './lanes.mjs'

const repo = 'ViquardProject/ViquardUI'
const output = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 60000 }).trim()
const head = output('git','rev-parse','HEAD')
const branch = output('git','branch','--show-current')
const dir = mkdtempSync(join(realpathSync(tmpdir()), 'viquard-review-'))
const logs = resolve('artifacts', 'review', head)
const started = Date.now()
const context = 'ViquardUI rendering'
// A separate read-only Actions job can publish its own check result.
// Both routes use the same full verifier and exact-commit evidence.
const reportOnly = process.argv[3] === '--report-only'
function current() {
  const rows = JSON.parse(output('gh','api',`repos/${repo}/pulls?state=open&base=main&head=ViquardProject:${branch}`))
  assert.equal(rows.length, 1, 'Expected one open PR from this branch to main')
  const [pr] = rows
  assert.equal(pr.head.sha, head, 'Push this exact commit before verifying')
  assert.equal(pr.head.repo.full_name, repo)
  assert(!pr.draft, 'Mark the PR ready for review first')
  assert.equal(output('git','merge-base',head,pr.base.sha),pr.base.sha,'Update from main first')
  return { base: pr.base.sha, number: pr.number }
}

function status(state, description) {
  if (reportOnly) return console.log(state, description)
  output('gh','api','-X','POST',`repos/${repo}/statuses/${head}`,
    '-f','context=' + context,'-f','state=' + state,'-f','description=' + description)
}

function run(cmd, args, timeout, env = {}) {
  const child = { ...process.env, ...env }
  for (const key of Object.keys(child)) {
    if (/^(GH_|GITHUB_|npm_config_|NODE_AUTH_TOKEN|NPM_TOKEN)/i.test(key)) delete child[key]
  }
  execFileSync(cmd, args, { cwd: dir, stdio: 'inherit', timeout, env: child })
}

function evidence(id, pr) {
  const api = 'repos/' + repo + '/actions/runs/' + id
  const record = JSON.parse(output('gh','api',api))
  assert.equal(String(record.id), id)
  const { jobs, total_count } = JSON.parse(output('gh','api',api + '/attempts/' + record.run_attempt + '/jobs'))
  assert.equal(jobs.length, total_count)
  const elapsed = checkRun(record, jobs, { repo, head, ...pr })
  const pressure = jobs.find(job => job.name === 'Replay pressure')
  const check = 'repos/' + repo + '/check-runs/' + pressure.id
  assert.equal(pressure.check_run_url, 'https://api.github.com/' + check)
  const name = 'pressure-' + record.run_attempt
  const archive = JSON.parse(output('gh','api',api + '/artifacts?name=' + name))
  assert.equal(archive.total_count, 1)
  const [item] = archive.artifacts
  assert.equal(item.name, name)
  assert.equal(item.expired, false)
  assert.equal(item.workflow_run.id, record.id)
  assert.equal(item.workflow_run.head_sha, head)
  assert.match(item.digest, /^sha256:[a-f0-9]{64}$/)
  return { id, attempt: record.run_attempt, elapsed, check, artifact: item.id, digest: item.digest }
}

async function verify() {
  assert.match(process.version, /^v24\./)
  assert(!process.env.VQ_WORKER && !process.env.VQ_REPLAY)
  assert.equal(output('git','status','--porcelain'), '', 'Commit the reviewed changes before verification')
  const [option, mode, ...extra] = process.argv.slice(2)
  assert(!extra.length && (mode === undefined || reportOnly))
  assert(option === undefined || /^--run=[1-9]\d*$/.test(option))
  if (reportOnly) assert(option, 'An independent report requires a completed run')
  const { base, number } = current()
  const local = await reviewedPlan(base, head)
  if (option) assert(local.length, 'An empty plan cannot verify a hosted run')
  if (!local.length) return console.log('No local rendering tasks for this PR.')
  console.log({ base, head, local, logs })
  // Invalidate any earlier result on this head before checking the new attempt.
  status('pending', 'Running selected browser and rendering checks')
  try {
    let hosted
    if (option) {
      assert.deepEqual(local.map(w => w.engine).sort(), [...engines].sort(), 'Expected a full replay')
      hosted = evidence(option.slice(6), { base, number })
    }
    mkdirSync(logs, { recursive: true })
    const archive = join(dir, 'candidate.tar')
    output('git','archive','--format=tar','-o',archive,head)
    run('tar',['-xf',archive],30000)
    run('pnpm',['install','--frozen-lockfile','--ignore-scripts','--prefer-offline'],120000)
    const gallery = readFileSync(join(dir,'index.html'))
    run('pnpm',['build'],40000)
    assert(gallery.equals(readFileSync(join(dir,'index.html'))), 'Gallery differs from the committed build')
    const browsers = local.filter(w => w.engine !== 'pressure')
    if (browsers.some(w => w.cases.some(c => ['consumer','continuity'].includes(c))) ||
        local.some(w => w.engine === 'pressure')) run('node',['tools/consumer.mjs'],45000)
    if (hosted) {
      const notes = JSON.parse(output('gh','api',hosted.check + '/annotations?per_page=100'))
      mkdirSync(join(dir,'artifacts'), { recursive:true })
      writeFileSync(join(dir,'artifacts/pressure.json'),pressureBytes(notes))
    } else {
      if (browsers.length) run('node',['tools/browser.mjs'],browserLimit, { VQ_REPLAY: JSON.stringify(browsers) })
      if (local.some(w => w.engine === 'pressure')) run('node',['tools/performance.mjs'],pressureLimit)
    }
    if (local.some(w => w.engine === 'pressure')) {
      const pressure = readFileSync(join(dir,'artifacts/pressure.json'))
      checkPressure(JSON.parse(pressure), gallery)
      writeFileSync(join(logs,'pressure.json'), pressure)
    }
    if (hosted) assert.deepEqual(evidence(hosted.id, { base, number }), hosted, 'Rendering run changed')
    assert.deepEqual(current(), { base, number }, 'PR or base changed')
    const seconds = Math.round((Date.now() - started) / 1000)
    const checks = (hosted ? browsers.flatMap(replayRounds) : browsers).reduce((sum,w) => sum + w.cases.length + (w.shard === 1 ? 4 : 0), 0)
    const platform = hosted ? 'Actions #' + hosted.id : process.platform
    const summary = { base, head, local, seconds, checks, node: process.version, platform, hosted }
    writeFileSync(join(logs,'rendering.json'), JSON.stringify(summary, null, 2) + '\n')
    status('success', `${checks} pages${local.length > browsers.length ? ' + pressure' : ''} · ${platform} · ${hosted ? hosted.elapsed / 1000 : seconds}s · base ${base.slice(0,8)}`)
    console.log('Rendering verified', head)
  } catch (error) {
    status('failure','Rendering check failed or candidate changed')
    throw error
  }
}
try { await verify() } finally { rmSync(dir, { recursive: true, force: true }) }
