import assert from 'node:assert/strict'
import test from 'node:test'
import { checkPlan, loadPlan } from './check-plan.mjs'

const valid = loadPlan()
test('the submitted plan is traceable', () => {
  assert.equal(checkPlan(valid).projects, 10)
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
reject('unknown component', delivery, 'C36', 'C38', /C38/)
reject('missing motion case', 'docs/design/motion.md', '| M09 ', '| M08 ', /M08/)
reject('duplicate work package', delivery, '| WP02 |', '| WP01 |', /WP01/)
reject('dependency on later work', delivery, '| WP01 | WP00 |', '| WP01 | WP11 |', /WP11/)
reject('orphaned case', delivery, 'M08，V03', 'M07，V03', /M08/)
reject('missing screenshot', 'README.md', 'chromium145.png', 'absent.png', /absent.png/)
reject('mutable citation', 'docs/research/web-implementations.md',
  /blob\/[a-f0-9]{40}\//, 'blob/main/', /main/)
reject('unclosed fence', 'docs/verification.md', '```json', 'json', /fence/)
reject('missing table cell', delivery, '| WP00 | 无 |', '| WP00 |', /table/)
reject('budget drift', source, '"maxShapes": 4', '"maxShapes": 5', /L2/)
reject('invalid stop rule', source, '"idleDrawsMax": 0', '"idleDrawsMax": 1', /idleDrawsMax/)
reject('entry size drift', source, '"baseCss": 10', '"baseCss": 20', /baseCss/)
reject('missing trial data', source, '"activeSeconds": 60', '"activeSeconds": 0', /activeSeconds/)

reject('unknown application scene', 'README.md', '?theme=dark#music', '?theme=dark#absent', /anchor absent/)
reject('invalid application display option', 'README.md', '?theme=dark#music', '?theme=dim#music', /query theme=dim/)
reject('invalid menu backdrop', 'README.md', 'glass=1#C19', 'glass=2#C19', /glass=2/)
reject('unknown lens mode', 'README.md', 'specimen=pull', 'specimen=snap', /specimen=snap/)
reject('unknown component accent', 'README.md', 'accent=rose', 'accent=absent', /accent=absent/)
reject('unknown gallery article', 'README.md', '?theme=dark#C13', '?theme=dark#C38', /anchor C38/)
