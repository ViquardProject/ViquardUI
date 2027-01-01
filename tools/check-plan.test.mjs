import assert from 'node:assert/strict'
import test from 'node:test'
import { checkPlan, loadPlan } from './check-plan.mjs'

const valid = loadPlan()
test('the submitted plan is traceable', () => {
  const plan = checkPlan(valid)
  assert.equal(plan.version, JSON.parse(valid.get('package.json')).version)
  assert.equal(plan.C, 78)
  assert.equal(plan.work, 12)
})

function reject(name, file, from, to, reason) {
  test(name, () => {
    const files = new Map(valid)
    const before = files.get(file)
    const after = before.replace(from, to)
    assert.notEqual(after, before)
    files.set(file, after)
    assert.throws(() => checkPlan(files), reason)
  })
}

const delivery = 'docs/delivery.md'
const source = 'spec/budgets.json'
reject('unknown component', delivery, 'C36', 'C79', /C79/)
reject('missing motion case', 'docs/design/motion.md', '| M09 ', '| M08 ', /M08/)
reject('duplicate work package', delivery, '| WP02 |', '| WP01 |', /WP01/)
reject('dependency on later work', delivery, '| WP01 | WP00 |', '| WP01 | WP11 |', /WP11/)
reject('orphaned case', delivery, 'M08，V03', 'M07，V03', /M08/)
const readme = 'README.md'
const gallery = 'docs/gallery/README.md'
reject('stale release', readme, /\[v[\d.]+\]/, '[v0]', /README release version/)
reject('stale download', readme, /download\/v[\d.]+\//, 'download/v0/', /release asset/)
reject('missing screenshot', readme, 'gallery.png', 'absent.png', /absent.png/)
reject('no preview', readme, /!\[/g, '[', /README screenshot/)
reject('missing handbook link', readme, 'docs/README.md', 'docs/usage.md', /handbook link/)
reject('orphan page', 'docs/README.md', 'gallery/music.md', 'gallery/document.md', /unlisted page .*music/)
reject('external repository', readme, 'ViquardUI/releases/download', 'example/releases/download', /external repository/)
reject('missing research fixture', 'docs/research/interaction-evidence.md',
  'chromium145.png', 'absent.png', /absent.png/)
reject('mutable citation', 'docs/research/liquid-glass.md',
  /blob\/[a-f0-9]{40}\//, 'blob/main/', /main/)
reject('unclosed fence', 'docs/verification.md', '```json', 'json', /fence/)
reject('missing table cell', delivery, '| WP00 | 无 |', '| WP00 |', /table/)
reject('budget drift', source, '"maxShapes": 4', '"maxShapes": 5', /L2/)
reject('invalid stop rule', source, '"idleDrawsMax": 0', '"idleDrawsMax": 1', /idleDrawsMax/)
reject('entry size drift', source, '"baseCss": 10', '"baseCss": 20', /baseCss/)
reject('missing trial data', source, '"activeSeconds": 60', '"activeSeconds": 0', /activeSeconds/)

reject('unknown application scene', gallery, '?theme=dark#music', '?theme=dark#absent', /anchor absent/)
reject('invalid application display option', gallery, '?theme=dark#music', '?theme=dim#music', /query theme=dim/)
reject('invalid menu backdrop', gallery, 'glass=1#C19', 'glass=2#C19', /glass=2/)
reject('unknown C26 date mode', 'docs/design/component-variants.md', '?picker=date#C26', '?picker=month#C26', /query picker=month/)
reject('unknown lens mode', gallery, 'specimen=pull', 'specimen=snap', /specimen=snap/)
reject('unknown component accent', gallery, 'accent=rose', 'accent=absent', /accent=absent/)
reject('unknown gallery article', gallery, '?theme=dark#C13', '?theme=dark#C99', /anchor C99/)

const inventory = 'docs/implementation.md'
reject('incorrect implementation owner', inventory, '筛选标签 | WP06', '筛选标签 | WP01', /assignments C02/)
reject('omitted variant', inventory, /^\| \[C31\].*\n/m, '', /inventory coverage/)
reject('duplicate gallery article', 'index.html', '<article id="C37"', '<article id="C37"><article id="C37"', /gallery coverage/)
reject('wrong demo link', inventory, '../index.html#C31) 列表', '../index.html#C32) 列表', /inventory link C31/)
reject('missing source entry', 'docs/design/sources.md', '[C37](../../index.html#C37)', '对话工具', /source coverage/)
reject('test label drift', inventory, '[sidebar](../tests/sidebar.browser.mjs)', '[nav](../tests/sidebar.browser.mjs)', /test entry C13/)
reject('wrong variant entry', inventory, '?example=C14', '?example=C17', /example link C14/)
reject('unknown variant entry', inventory, '?example=C01', '?example=C09', /query example=C09/)
reject('wrong variant status', inventory, '已接入联动 | 失败保留原宽', '已接入变体 | 失败保留原宽', /example status C01/)
reject('wrong integration suite', inventory, '[control-variants](../tests/control-variants.browser.mjs)',
  '[layer-variants](../tests/layer-variants.browser.mjs)', /example suite C01/)

test('a prerelease verifies the new package separately from published downloads', () => {
  const files = new Map(valid)
  const pkg = JSON.parse(files.get('package.json'))
  const current = pkg.version
  const stableVersion = pkg.stableVersion ?? current
  const version = '9.0.0-rc.2'
  files.set('package.json', JSON.stringify({ ...pkg, version, stableVersion }))
  files.set('README.md', files.get('README.md').replace('`v'+current+'`','') + '\n`v' + version + '`\n')
  assert.throws(() => checkPlan(files), /candidate tarball/)
  files.set('docs/usage.md', files.get('docs/usage.md') + '\nviquard-ui-' + version + '.tgz\n')
  assert.equal(checkPlan(files).version, version)
  files.set('package.json', JSON.stringify({ ...pkg, version, stableVersion: undefined }))
  assert.throws(() => checkPlan(files), /missing stable release/)
  files.set('package.json', JSON.stringify({ ...pkg, version: '9.0.0', stableVersion }))
  assert.throws(() => checkPlan(files), /stable build must use its own version/)
})
