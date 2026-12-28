import { copyFileSync, readdirSync, writeFileSync, readFileSync } from 'node:fs'

export function packageLibrary() {
  const { name, version, license } = JSON.parse(readFileSync('package.json', 'utf8'))
  const fields = {
    './style.css': './viquard.css',
    './base.css': './base.css',
    './components/copy': './packages/components/shared/copy.js',
    './config': './packages/dom/config.js',
    './tokens': './packages/tokens/index.js',
    './glass': './packages/glass/index.js',
    './dom/morph': './packages/dom/morph.js',
    './dom/presence': './packages/dom/presence.js',
    './dom/optics': './packages/dom/optics.js',
    './dom/pressure': './packages/dom/pressure.js',
    './dom/preferences': './packages/dom/preferences.js',
    './dom/strain': './packages/dom/strain.js',
    './dom/point': './packages/dom/point.js'
  }
  for (const part of ['basic', 'adjust', 'nav', 'data', 'fields', 'surfaces', 'collection']) {
    fields['./components/' + part] = './packages/components/' + part + '.js'
  }
  for (const part of ['adjust', 'adjust-motion', 'quality', 'nav', 'data']) {
    fields['./core/' + part] = './packages/core/' + part + '.js'
  }
  copyFileSync('LICENSE', 'dist/LICENSE')
  const files = ['LICENSE', 'base.css', 'viquard.css']
  for (const file of readdirSync('packages', { recursive: true }).sort()) {
    if (!file.endsWith('.ts')) continue
    const stem = 'packages/' + file.slice(0, -3)
    files.push(stem + '.js', stem + '.d.ts')
  }
  const manifest = { name, version, license, private: true, type: 'module', files, exports: fields }
  writeFileSync('dist/package.json', JSON.stringify(manifest, null, 2) + '\n')
}
