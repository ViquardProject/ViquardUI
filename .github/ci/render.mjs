// Run only from a reviewed checkout. Never pull or run another author's code unattended.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, realpathSync, mkdirSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { pathToFileURL } from 'node:url'

const repo = 'ViquardProject/ViquardUI'
const output = (cmd, ...args) => execFileSync(cmd, args, { encoding: 'utf8', timeout: 60000 }).trim()
const head = output('git','rev-parse','HEAD')
const branch = output('git','branch','--show-current')
const dir = mkdtempSync(join(realpathSync(tmpdir()), 'viquard-review-'))
const logs = resolve('artifacts', 'review', head)
const started = Date.now()
const context = 'ViquardUI rendering'
function current() {
  const rows = JSON.parse(output('gh','api',`repos/${repo}/pulls?state=open&base=main&head=ViquardProject:${branch}`))
  assert.equal(rows.length, 1, 'Expected one open PR from this branch to main')
  const [pr] = rows
  assert.equal(pr.head.sha, head, 'Push this exact commit before verifying')
  assert.equal(pr.head.repo.full_name, repo)
  assert(!pr.draft, 'Mark the PR ready for review first')
  assert.equal(output('git','merge-base',head,pr.base.sha),pr.base.sha,'Update from main first')
  return pr.base.sha
}

function status(state, description) {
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

async function verify() {
  assert.match(process.version, /^v24\./)
  assert(!process.env.VQ_WORKER && !process.env.VQ_REPLAY)
  assert.equal(output('git','status','--porcelain'), '', 'Commit the reviewed changes before verification')
  const base = current()
  const policy = join(dir, 'base-plan.mjs')
  writeFileSync(policy, output('git','show',base + ':.github/ci/plan.mjs'))
  const { workers } = JSON.parse(output(process.execPath, policy, base))
  const assignment = join(dir, 'hosts.mjs')
  const revision = base === 'a2f3757ee62976162484c4696d9a8cf692ab759f' ? head : base
  writeFileSync(assignment, output('git','show',revision + ':.github/ci/distribute.mjs'))
  const { distribute } = await import(pathToFileURL(assignment).href)
  const { local } = distribute(workers)
  if (!local.length) return console.log('No local rendering tasks for this PR.')
  console.log({ base, head, local, logs })
  mkdirSync(logs, { recursive: true })
  status('pending', 'Running selected browser and rendering checks')
  try {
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
    if (browsers.length) run('node',['tools/browser.mjs'],660000, { VQ_REPLAY: JSON.stringify(browsers) })
    if (local.some(w => w.engine === 'pressure')) {
      run('node',['tools/performance.mjs'],220000)
      writeFileSync(join(logs,'pressure.json'), readFileSync(join(dir,'artifacts/pressure.json')))
    }
    assert.equal(current(), base, 'PR base changed')
    const seconds = Math.round((Date.now() - started) / 1000)
    const checks = browsers.reduce((sum,w) => sum + w.cases.length + (w.shard === 1 ? 4 : 0), 0)
    const summary = { base, head, local, seconds, checks, node: process.version, platform: process.platform }
    writeFileSync(join(logs,'rendering.json'), JSON.stringify(summary, null, 2) + '\n')
    status('success', `${checks} pages${local.length > browsers.length ? ' + pressure' : ''} · ${process.platform} · ${seconds}s · base ${base.slice(0,8)}`)
    console.log('Rendering verified', head)
  } catch (error) {
    status('failure','Rendering check failed or candidate changed')
    throw error
  }
}
try { await verify() } finally { rmSync(dir, { recursive: true, force: true }) }
