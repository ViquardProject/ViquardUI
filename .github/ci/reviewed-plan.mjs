import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'

// Both local reviews and isolated workers select against the protected base.
export async function reviewedPlan(base, head) {
  const dir = mkdtempSync(join(tmpdir(), 'viquard-plan-'))
  try {
    const policy = join(dir, 'plan.mjs'), assignment = join(dir, 'distribute.mjs')
    const revision = base === 'a2f3757ee62976162484c4696d9a8cf692ab759f' ? head : base
    writeFileSync(policy, execFileSync('git', ['show', base + ':.github/ci/plan.mjs']))
    writeFileSync(assignment, execFileSync('git', ['show', revision + ':.github/ci/distribute.mjs']))
    const env = { ...process.env }
    for (const key of ['BASE', 'GITHUB_OUTPUT', 'GITHUB_STEP_SUMMARY']) delete env[key]
    const plan = JSON.parse(execFileSync(process.execPath, [policy, base], { env, timeout: 60000 }))
    assert.equal(plan.base, base)
    assert.equal(plan.head, head)
    const { distribute } = await import(pathToFileURL(assignment).href)
    return distribute(plan.workers).local
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}
