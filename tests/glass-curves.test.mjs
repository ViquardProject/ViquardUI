import {test} from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import * as timing from '../dist/packages/tokens/timing.js'
import { fieldMarkup } from '../dist/packages/components/fields.js'
import { collectionMarkup } from '../dist/packages/components/collection.js'
import { surfaceMarkup } from '../dist/packages/components/surfaces.js'
import { sliderMarkup } from '../dist/packages/components/adjust.js'

const points=JSON.parse(fs.readFileSync('tests/fixtures/glass-points.json'))
function bezier(curve){
  const [a,b,c,d]=curve.slice(13,-1).split(',').map(Number)
  const coordinate=(x,y,t)=>3*t*(1-t)*(x*(1-t)+y*t)+t**3
  return t=>{
    let lo=0,hi=1
    for(let i=0;i<24;i++){
      const u=(lo+hi)/2
      if(coordinate(a,c,u)>t)hi=u
      else lo=u
    }
    return coordinate(b,d,lo)
  }
}
test('measured motion has a bounded residual on the odd, held-out presentation samples',()=>{
  for(const [k,name,max] of [['seat','seatCurve',.011],['lift','rimCurve',.044],['expand','expandCurve',.03]]) {
    const ease=bezier(timing[name]),samples=points[k]
    const initial=k==='expand'?0:samples[0][1], [ms,z]=samples.at(-1)
    const sq=samples.filter((_,i)=>i%2).map(([t,y])=>(ease(t/ms)-(y-initial)/(z-initial))**2)
    const rms=Math.sqrt(sq.reduce((a,b)=>a+b)/sq.length)
    assert(rms<max,k+' '+rms)
  }
})
test('settle, panel, press and glint motions advance monotonically and finish at rest',()=>{
  for(const [key,value] of Object.entries(timing)) {
    if(!key.endsWith('Curve'))continue
    const ease=bezier(value)
    for(let i=1;i<=240;i++)assert(ease(i/240)>=ease((i-1)/240),key)
    assert(ease(.9999)>.999999,key)
  }
})
test('the public inspector and the standalone slider share both controls and escape host labels',()=>{
  const name='Air <&>'
  const a=surfaceMarkup({kind:'inspector',label:name},{radius:'Radius',saturation:'Chroma',apply:'Publish'})
  const c=sliderMarkup({label:'Radius',name:'radius',value:18,max:56,unit:''})
  assert(a.includes(c) && a.includes('Chroma') && a.includes('Publish'))
  assert.equal(a.match(/data-adjust="slider"/g).length,2)
  for(const html of [a,fieldMarkup({kind:'rating',label:name}),collectionMarkup({kind:'dial',label:name,value:4})]) {
    assert(!html.includes(name))
    assert(!/[\p{Script=Han}]/u.test(html))
  }
})
test('compiled components contain no embedded Chinese UI labels or generated Chinese CSS content',()=>{
  for(const file of fs.readdirSync('dist/packages/components',{recursive:true}).filter(f=>f.endsWith('.js'))) {
    const source=fs.readFileSync('dist/packages/components/'+file,'utf8')
    assert(!/\p{Script=Han}/u.test(source.replace(/\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm,'')),file)
  }
  assert(!/content:[^;{}]*\p{Script=Han}/u.test(fs.readFileSync('dist/viquard.css','utf8')))
})
test('CSS transitions declare timing and WAAPI uses explicit curves for glass',()=>{
  for(const dir of ['apps/lab','packages/components','packages/dom']) {
    for(const name of fs.readdirSync(dir,{recursive:true}).filter(n=>/\.(css|ts)$/.test(n))) {
      const path=dir+'/'+name
      const code=fs.readFileSync(path,'utf8').replace(/\/\*[\s\S]*?\*\//g,'')
      // Keep intentionally linear progress and discrete transitions. Catch
      // named defaults, and bare shorthand durations that silently use ease.
      if(name.endsWith('.css')) {
        for(const [,value] of code.matchAll(/(?:^|[;{\s])(?:transition|animation)\s*:\s*([^;}]+)/gm)){
          assert(!/(?:^|\s)ease(?:-in(?:-out)?|-out)?(?=\s|,|$)/.test(value),path+' '+value)
          assert(!/(?:^|,)\s*[-\w]+\s+var\(--vq-(press|lift|fade|present|morph|select)(?:,[^)]*)?\)\s*(?=,|$)/.test(value),path+' '+value)
          const plain=value.replace(/\([^()]*\)/g,'()').replace(/\([^()]*\(\)[^()]*\)/g,'()')
          for(const item of plain.split(',')){
            if(!/(?:^|\s)[\d.]+m?s\s*$/.test(item))continue
            assert(/\b(?:cubic-bezier|linear|steps|step-end|step-start|var)\b/.test(item),path+' '+item)
          }
        }
      } else assert(!/['"]ease(?:-in(?:-out)?|-out)?['"]/.test(code),path)
    }
  }
})
