// Optional lab artifacts, never loaded by the component package.
import { createHash } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs'
import { join, resolve } from 'node:path'
import assert from 'node:assert/strict'
import { sources } from './replay-sources.mjs'

const root = resolve(process.argv[2])
const preflight = process.argv.includes('--prepare')
const out = resolve('artifacts/replays')
const cache = join(root,'encoded')
const hash = data => createHash('sha256').update(data).digest('hex')
const sha = hash(readFileSync('index.html'))
const prior = hash(readFileSync(join(root,'baseline.html')))
const list = sources(root)
mkdirSync(cache,{recursive:true})
mkdirSync(out,{recursive:true})

function encode(batch) {
  const data = execFileSync('ffmpeg', [
    '-v','error','-threads','2','-f','image2pipe','-c:v','png','-i','pipe:0',
    '-threads','2','-c:v','libwebp','-quality','95','-compression_level','2','-f','image2pipe','-'
  ],{input:Buffer.concat(batch.map(row=>row.image)),maxBuffer:64*1024*1024})
  let offset = 0
  for (const sample of batch) {
    assert.equal(data.toString('ascii',offset,offset+4),'RIFF')
    const end = offset + 8 + data.readUInt32LE(offset+4)
    assert(end <= data.length)
    writeFileSync(sample.path,data.subarray(offset,end))
    offset = end
  }
  assert.equal(offset,data.length)
}

function atlas(rows) {
  const dimensions = new Map()
  for (const row of rows) {
    if (existsSync(row.path)) continue
    const size = row.image.readUInt32BE(16)+'x'+row.image.readUInt32BE(20)
    if (!dimensions.has(size)) dimensions.set(size,[])
    dimensions.get(size).push(row)
  }
  for (const set of dimensions.values()) {
    for (let i=0;i<set.length;i+=48) encode(set.slice(i,i+48))
  }
  return rows.map(({path})=>readFileSync(path).toString('base64'))
}

function validate(group,folder,key,expected) {
  const fields = group==='fields' || group.startsWith('page')
  const name = fields?'capture':key
  const log = JSON.parse(readFileSync(join(root,group,folder,name+'.json')))
  assert.equal(log.sha,expected,group+' '+folder+' '+key)
  if (fields) {
    const sample = log.outcomes.find(c=>c.id===key)
    assert(sample)
    if (group.startsWith('page')) {
      assert.equal(sample.finalTier,'L2')
      assert(sample.presentation.every(f=>f.tier==='L2'))
      if (folder==='live') assert(sample.stateMatchesNative,group)
    }
    return sample.state
  }
  if (log.state) assert(log.state.every(f=>f.tier==='L2'))
  else if (log.frames.some(f=>'tier' in f)) assert(log.frames.every(f=>f.tier==='L2'))
  return log.state?.at(-1).active ?? log.frames?.at(-1).value
}

function publish(c) {
  const {id,group,slug,key,title,note,kind,events} = c
  const before = ['nav','minimize'].includes(group)?'prior':'before'
  const paired = group === 'dismiss'
  const baseline = ['appkit','nested'].includes(group) ? hash(readFileSync(join(root,group,'baseline.html'))) : prior
  const initial = paired ? null : validate(group,before,key,baseline)
  const final = !preflight && validate(group,'live',key,sha)
  const rows = [], seen = new Map()
  function image(folder,index) {
    const image = readFileSync(join(root,group,folder,key+'-'+index+'.png'))
    const digest = hash(image)
    if (!seen.has(digest)) {
      seen.set(digest,rows.length)
      rows.push({image,path:join(cache,digest+'.webp')})
    }
    return seen.get(digest)
  }
  const frames = c.frames.map(f=>[...f,image('native',f[0]),paired ? null : image(before,f[0]),preflight ? -1 : image('live',f[0])])
  const images = atlas(rows)
  if (preflight) return
  const meta = {id,group,slug,key,title,note,kind,initial,final,baseline:paired?null:baseline,count:frames.length}
  const record = {slug,frames,images}
  const payload = 'window.vqFrames('+JSON.stringify(record)+')'
  writeFileSync(join(out,slug+'.js'),payload)
  console.log(slug,frames.length,images.length,Math.round(payload.length/1024)+' KiB')
  return {...meta,events,clock:c.frames,hash:hash(payload)}
}

const manifest = list.map(publish)
if (!preflight) {
  const choices = manifest.map(({clock,events,hash,...entry})=>entry)
  const total = list.reduce((s,c)=>s+c.frames.length,0)
  const info = {sha,prior,total,mac:manifest.some(c=>c.group==='appkit')?'27.2':null,runtime:'27.3',sdk:'iphonesimulator27.3',tier:'L2'}
  const defaults = {
    'compare':'C33','navigation-replay':'C19','controls-replay':'controls-dock',
    'dark-replay':'dark-dock','fields-replay':'C33','fast-switch':'switch-fast',
    'switch-replay':'switch-open','optical-timing':'controls-segment','volume-replay':'volume-press'
  }
  const template = readFileSync(new URL('../dist/replay-template.html',import.meta.url),'utf8')
  for (const [name,first] of Object.entries(defaults)) {
    assert(list.some(s=>s.slug===first))
    const html = template.replace('/* RECORDS */',()=>JSON.stringify({choices,first,...info}))
    writeFileSync('artifacts/'+name+'.html',html)
  }
  writeFileSync('artifacts/ios27-index.json',JSON.stringify({...info,manifest},null,2))
  console.log(choices.length,'cases,',total,'frames,',sha)
}
