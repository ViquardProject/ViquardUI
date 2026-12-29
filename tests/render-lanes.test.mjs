import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { assignLane, replayRounds, checkRun, checkPages, checkPressure, pressureNotices, pressureBytes } from '../.github/ci/lanes.mjs'

test('Checks transfers the full pressure file once and rejects a damaged or missing report', () => {
  const bytes = Buffer.from(JSON.stringify({ name:'滑动', gaps:[16.7,33.3] }) + '\n')
  const note = { ...pressureNotices(bytes)[0], annotation_level:'notice' }
  assert.deepEqual(pressureBytes([{title:'other'},note]),bytes)
  for (const notes of [[],[note,note],[{...note,annotation_level:'warning'}],
    [{...note,message:note.message.slice(0,-8)}],[{...note,message:note.message+'!'}]]) {
    assert.throws(() => pressureBytes(notes))
  }
})

test('long reports survive out-of-order Checks delivery but never truncation or splicing', () => {
  const report = Array.from({length:240},(_,i)=>createHash('sha256').update('sample'+i).digest('hex'))
  const bytes = Buffer.from(JSON.stringify(report))
  const notes = pressureNotices(bytes).map(note => ({ ...note, annotation_level:'notice' }))
  assert(notes.length > 2)
  assert(notes.every(note=>note.message.length < 4096))
  assert.deepEqual(pressureBytes([ ...notes ].reverse()), bytes)
  const [a,b,...rest] = notes
  const wrong = note => ({...note,title:note.title.replace(/[a-f0-9]{64}$/, '0'.repeat(64))})
  for (const altered of [
    [a,...rest], [a,a,...rest], [...notes,a], [a,wrong(b),...rest], notes.map(wrong),
    [{...a,title:a.title.replace('1/','0/')},b,...rest],
    [{...a,message:a.message.slice(0,-4)},b,...rest],
    [b,{...a,message:b.message},...rest], [...notes.slice(0,-1),{...notes.at(-1),message:'AAAA'}],
  ]) assert.throws(()=>pressureBytes(altered))
  assert.throws(()=>pressureNotices(Buffer.from(JSON.stringify(Array.from({length:1200},
    (_,i)=>createHash('sha256').update('event'+i).digest('hex'))))),/annotation budget/)
})

const repo = 'ViquardProject/ViquardUI', head = 'a'.repeat(40), base = 'b'.repeat(40)
const pr = { repo, head, base, number: 4 }
const ok = 'success'
const run = {
  id: 101, run_attempt: 2, repository: { full_name: repo }, head_repository: { full_name: repo },
  path: '.github/workflows/reviewed-render.yml', event: 'push', head_sha: head,
  head_branch: 'ci/render-reviewed-4-' + base, conclusion: ok
}
const iso = ms => new Date(1700000000000 + ms).toISOString()
function job(engine, start, duration) {
  const step = { name: 'Run assigned checks', conclusion: ok,
    started_at: iso(start), completed_at: iso(start + duration) }
  return { name: 'Replay ' + engine, run_id: run.id, run_attempt: 2, head_sha: head,
    conclusion: ok, started_at: iso(0), completed_at: iso(1200000), steps: [step] }
}
const jobs = [job('chromium',0,291602), job('firefox',20000,307539),
  job('webkit',10000,460358), job('pressure',100000,217000),
  job('chromium-2',0,291602), job('webkit-2',10000,460358),
  job('webkit-3',10000,460358), job('firefox-2',20000,307539)]
test('hosted shards preserve every chosen page and each required cold replay exactly once', () => {
  for (const engine of ['chromium','firefox','webkit']) for (const shard of [1,2]) {
    const batch = { engine, shard, cases:['timing','platform','x','y','collection-variants'] }
    const lanes = [engine,engine+'-2']
    if (engine === 'webkit') lanes.push('webkit-3')
    const parts = lanes.map(lane=>assignLane([batch],lane))
    assert.deepEqual(parts.map(job=>job.shard),engine === 'webkit' ? [shard,2,3] : [shard,2])
    assert(parts.every(job=>job.engine===engine))
    const pages = jobs=>jobs.flatMap(job=>replayRounds(job).flatMap(round=>round.cases)).sort()
    assert.deepEqual(pages(parts),pages([batch]))
    assert.deepEqual(parts.flatMap(job=>job.cases).sort(),[...batch.cases].sort())
    for (const lane of lanes) assert.throws(()=>checkRun(run,jobs.filter(job=>job.name!=='Replay '+lane),pr))
  }
})
test('browser hosts share one 660s wall clock including skew; pressure keeps its 220s limit', () => {
  assert.equal(checkRun(run,jobs,pr),470358)
  const changed = j => jobs.map(other => other.name === j.name ? j : other)
  assert.equal(checkRun(run,changed(job('webkit',200000,460000)),pr),660000)
  for (const j of [job('webkit',200001,460000), job('pressure',0,220001),
    job('webkit',599141,460358), job('chromium',40,-1)]) {
    assert.throws(() => checkRun(run,changed(j),pr))
  }
})
test('whole-second Actions timestamps cannot prove a run at the deadline finished in time', () => {
  function rounded(engine, duration) {
    const j = job(engine, 0, duration)
    for (const key of ['started_at', 'completed_at']) {
      j.steps[0][key] = j.steps[0][key].replace(/\.\d+Z$/, 'Z')
    }
    return jobs.map(other => other.name === j.name ? j : other)
  }
  assert.equal(checkRun(run,rounded('webkit',659999),pr),659999)
  assert.throws(() => checkRun(run,rounded('webkit',660800),pr))
  assert.throws(() => checkRun(run,rounded('pressure',220001),pr))
  assert.doesNotThrow(() => checkRun(run,rounded('pressure',219999),pr))
})
test('only the complete reviewed run for this repository, PR, candidate, base and attempt qualifies', () => {
  for (const delta of [{event:'pull_request'}, {path:'other.yml'}, {head_branch:'ci/render-reviewed-4-' + head},
    {head_sha:base}, {conclusion:'cancelled'}, {head_repository:{full_name:'other'}}, {run_attempt:3}]) {
    assert.throws(() => checkRun({...run,...delta},jobs,pr))
  }
  assert.throws(() => checkRun(run,jobs.slice(0,3),pr))
  assert.throws(() => checkRun(run,[...jobs,jobs[0]],pr))
  const [first, ...rest] = jobs
  for (const delta of [{run_id:27},{run_attempt:1},{conclusion:'skipped'},{head_sha:base},{steps:[]},
    {steps:[{...first.steps[0],conclusion:'failure'}]}, {steps:[{...first.steps[0],completed_at:null}]}]) {
    assert.throws(() => checkRun(run,[{...first,...delta},...rest],pr))
  }
})
test('replay counts every assigned page exactly once', () => {
  const lane = { engine:'firefox', cases:['timing','platform'], shard:2 }
  const timing = 'PASS firefox timing.browser.mjs 3310 ms\n'
  const platform = 'PASS firefox platform.browser.mjs 3210 ms\n'
  const log = timing + platform
  checkPages(lane,log)
  for (const bad of [timing, timing + timing, log + platform, log + 'FAIL extra',
    log.replace('firefox','webkit'), log + 'PASS firefox-390 423 ms']) {
    assert.throws(() => checkPages(lane,bad))
  }
  assert.throws(() => checkPages({...lane,shard:1},log))
  checkPages({...lane,shard:1},log + [320,390,960,1440].map(w=>'PASS firefox-' + w + ' 21 ms').join('\n'))
})
test('pressure evidence must include this exact build, both widths and the idle check', () => {
  const sha256 = createHash('sha256').update('gallery').digest('hex')
  const sample = { samples:1, gaps:[16] }
  const report = { webgl:false, cpuSlowdown:4, idle:{ seconds:60,callbacks:0,canvasDraws:0 },
    cases:['dist/native.html','dist/base.html','index.html','index.html'].map(path=>({ path,sha256,...sample })) }
  for (const key of ['segments','toggle','dock','toggle3x','segments3x','dock3x']) report[key] = sample
  checkPressure(report,'gallery')
  assert.throws(() => checkPressure(report,'different'))
  for (const delta of [{callbacks:1},{canvasDraws:1},{seconds:0},{seconds:59}]) {
    assert.throws(() => checkPressure({...report,idle:{...report.idle,...delta}},'gallery'))
  }
  for (const bad of [{samples:0,gaps:[]},{samples:2,gaps:[16]},{samples:1,gaps:[null]},{samples:1,gaps:[-1]}]) {
    assert.throws(() => checkPressure({...report,segments:bad},'gallery'))
    const cases = report.cases.map(row => ({...row,...bad}))
    assert.throws(() => checkPressure({...report,cases},'gallery'))
  }
  assert.throws(() => checkPressure({...report,dock3x:null},'gallery'))
})

test('the reviewed plan runs in full before two independent interaction passes', () => {
  const focus = ['collection-variants','platform','timing']
  const full = {engine:'firefox',shard:1,cases:['data',...focus,'union']}
  const repeat = {engine:'firefox',shard:2,cases:focus}
  assert.deepEqual(replayRounds(full),[full,repeat,repeat])
  const unrelated = {...full,cases:['data','union']}
  assert.deepEqual(replayRounds(unrelated),[unrelated])
  const only = {...full,cases:['platform']}
  assert.deepEqual(replayRounds(only).map(job=>job.cases),[['platform'],['platform'],['platform']])
})
