import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { parseDesign,resolveTokens } from '../dist/packages/dom/config.js'
import { demos } from '../dist/apps/lab/demos.js'
import { alternatives } from '../dist/apps/lab/examples.js'

const read=path=>JSON.parse(readFileSync(path,'utf8'))
const ids=read('dist/components.json').map(c=>c.id).sort()
const catalog=new Set(ids)

test('design catalog, mobile and desktop cover exactly the same components',()=>{
  assert.equal(catalog.size,78)
  assert.deepEqual(demos.map(d=>d.id).sort(),ids)
  for (const mode of ['mobile','desktop']) assert.deepEqual(read('tests/fixtures/'+mode+'.json').map(c=>c.id),ids)
  assert.equal(alternatives.size,18)
  assert.deepEqual(read('dist/components.json').filter(c=>c.variant).map(c=>c.id).sort(),[...alternatives.keys()].sort())
  assert.equal((readFileSync('index.html','utf8').match(/<article id="C\d+"[^>]*data-vq-component="C\d+"/g)||[]).length,78)
  assert.deepEqual(parseDesign(read('viquard.config.json'),catalog),read('viquard.config.json'))
})

test('gallery presses cannot invalidate every control through a root :has() selector', () => {
  // Blink groups descendant invalidations for :has(), even for unrelated
  // state changes such as a button pulse inside a different card.
  const css = readFileSync('index.html','utf8').match(/<style[^>]*>([\s\S]*?)<\/style>/g)
  assert.ok(css?.length)
  for (const sheet of css) assert.doesNotMatch(sheet, /(?:\bhtml|\bbody|:root):has\(/)
})

test('settings are bounded, isolated and reject unknown or unsafe overrides',()=>{
  for (const bad of [{version:0},{tier:'L3'},{theme:'dim'},{palette:'other'},{holdOptics:1},{navigation:'slim'},
    {tint:101},{tint:NaN},{tint:5.5},{script:'abc'}, {tokens:{body:10}},{light:{accent:'red'}},
    {tokens:{font:'url(abc)'}},{dark:{'panel-radius':-1}},{dark:{color:'#112233'}},
    {components:{C79:{}}},{components:{C01:{style:'red'}}},{components:{C01:{copy:{'打开{name}':'打开'}}}},
    {components:{C01:{copy:{'项目':'  '}}}},JSON.parse('{"tokens":{"__proto__":{}}}')]) {
    assert.throws(()=>parseDesign({version:1,...bad},catalog),TypeError)
  }
  const app={version:1,components:{CustomerPicker:{tokens:{body:18},copy:{'打开{name}':'Open {name}'}}}}
  const result=parseDesign(app)
  app.components.CustomerPicker.tokens.body=99
  assert.equal(result.components.CustomerPicker.tokens.body,18)
})

test('theme overrides, units and derived controls share the selected accent',()=>{
  const scope={tokens:{accent:'#336699',body:18,'menu-radius':17,tracking:-.03},
    dark:{accent:'#aabbcc', 'switch-on':'#008f88'}}
  const light=resolveTokens(scope,false), dark=resolveTokens(scope,true)
  assert.equal(light['--vq-body'],'1.125rem')
  assert.equal(light['--vq-menu-radius'],'17px')
  assert.equal(light['--vq-tracking'],'-0.03em')
  assert.equal(light['--vq-switch-on'],'#336699')
  assert.equal(dark['--vq-dock-ink'],'#aabbcc')
  assert.equal(dark['--vq-switch-on'],'#008f88')
})
