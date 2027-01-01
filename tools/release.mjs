// This only creates local assets. A GitHub release and npm publication are separate operations.
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { copyFileSync,mkdirSync,readFileSync,writeFileSync } from 'node:fs'
import { join, resolve } from 'node:path'
import { parseDesign } from '../dist/packages/dom/config.js'

const read=path=>JSON.parse(readFileSync(path,'utf8'))
const {version,name}=read('package.json')
assert.match(version,/^\d+\.\d+\.\d+(?:-[a-z]+\.\d+)?$/)
const built=read('dist/package.json')
assert.equal(built.version,version)
assert.equal(built.name,name)
assert.equal(built.private,true)
assert.equal(built.license,'MIT')
const license=readFileSync('LICENSE','utf8')
assert.equal(readFileSync('dist/LICENSE','utf8'),license)
const target=resolve('artifacts/release/v'+version)
mkdirSync(target,{recursive:true})
const catalog=read('dist/components.json')
const ids=catalog.map(c=>c.id).sort()
const known=new Set(ids)
assert.equal(known.size,ids.length,'Duplicate component ids in catalog')
const config=parseDesign(read('viquard.config.json'),known)
// Each HTML file can be downloaded on its own. Keep the complete notice
// with the embedded icon set, even when packaging outside the zip.
const notice=readFileSync('assets/studio/LICENSE-Phosphor','utf8')
assert.match(notice,/Copyright \(c\) 2023 Phosphor Icons/)
const assets=['Liquid-Glass-Components.html','Liquid-Glass.html','components.json','viquard.config.json','LICENSE']
for (const name of assets) {
  const path=name==='viquard.config.json' || name==='LICENSE' ? name : 'dist/'+name
  if (name.endsWith('.html')) {
    const html=readFileSync(path,'utf8')
    assert(html.includes('<!-- '+license+' -->'),name+' is missing the ViquardUI license')
    assert(html.includes('<!-- '+notice+' -->'),name+' is missing the Phosphor MIT notice')
    const match=html.match(/<script type="application\/json" id="lab-design">([^<]*)<\/script>/)
    assert.deepEqual(JSON.parse(match[1]),config)
    assert.deepEqual([...html.matchAll(/<article id="(C\d+)"/g)].map(m=>m[1]).sort(),ids,
      name+' does not match the component catalog')
  }
  copyFileSync(path,join(target,name))
}
const [pack]=JSON.parse(execFileSync('npm',['pack','--json','--ignore-scripts','--pack-destination',target],{cwd:'dist'}))
assert.equal(pack.version,version)
assert(pack.files.some(f=>f.path==='LICENSE'))
assert(pack.files.every(f=>/^(packages\/|base\.css$|viquard\.css$|package\.json$|LICENSE$)/.test(f.path)))
assets.push(pack.filename)
const lines=assets.sort().map(name=>createHash('sha256').update(readFileSync(join(target,name))).digest('hex')+'  '+name)
writeFileSync(join(target,'SHA256SUMS'),lines.join('\n')+'\n')
console.log(target, assets)
