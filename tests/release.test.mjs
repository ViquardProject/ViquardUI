import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'

const read = path => readFileSync(path, 'utf8')

test('every standalone gallery keeps the Phosphor notice with its icons', () => {
  const notice = read('assets/studio/LICENSE-Phosphor')
  const icons = read('assets/studio/phosphor.svg')
  assert.match(notice, /MIT License\s+Copyright \(c\) 2023 Phosphor Icons/)
  assert.match(notice, /The above copyright notice and this permission notice shall be included/)
  assert.match(notice, /OTHER DEALINGS IN THE\s+SOFTWARE\.\s*$/)
  assert.match(icons, /<symbol id="ph-/)
  for (const path of ['index.html', 'dist/Liquid-Glass-Components.html', 'dist/Liquid-Glass.html']) {
    const html = read(path)
    assert(html.includes(icons), path + ' lost the icon set')
    assert(html.includes('<!-- ' + notice + ' -->'), path + ' lost the license')
  }
})

test('the installable library stays private and excludes gallery assets', () => {
  const manifest = JSON.parse(read('dist/package.json'))
  const source = JSON.parse(read('package.json'))
  assert.equal(manifest.private, true)
  assert.equal(manifest.name, source.name)
  assert.equal(manifest.version, source.version)
  assert(manifest.files.length > 0)
  for (const file of manifest.files) {
    assert.match(file, /^(?:packages\/.+\.(?:js|d\.ts)|(?:base|viquard)\.css)$/)
  }
})
