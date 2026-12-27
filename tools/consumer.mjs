import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdtempSync, readFileSync, writeFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { resolve, join } from 'node:path'
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { pathToFileURL } from 'node:url'
import { build } from 'esbuild'
import { gzipSync } from 'node:zlib'

const limits = JSON.parse(readFileSync('spec/budgets.json', 'utf8')).entryGzipKiB
const folder = mkdtempSync(join(tmpdir(), 'viquard-host-'))
const shell = `<!doctype html><html lang="zh-CN" data-tier="L0"><head><meta charset="utf-8">
  <meta name="viewport" content="width=device-width,initial-scale=1">
  <title>基础操作对照 · Viquard UI</title><style>
  body { font: 1rem system-ui; margin: 1.5rem; color: #1a2135; background: #f6f8fa; }
  main { display: grid; gap: 20px; justify-items: start; max-width: 22rem; margin: auto; }
  main > div, main > label { width: 100%; } h1 { font-size: 1.4rem; }
  button { font: inherit; } .vq-nav button { border: none; background: transparent; }
  [role=tabpanel] { padding: 1rem; } [aria-pressed=true] { color: #1057d2; }
  </style></head><body>`

const native = `<main><h1>原生控件</h1><button>收藏</button>
  <label>通知 <input type="checkbox" checked></label>
  <label>音量 <input aria-label="音量" type="range" min="0" max="100" value="25"></label>
  <div>${['日', '周', '月'].map((v, i) => `<label><input type="radio" name="scope" ${i ? '' : 'checked'}>${v}</label>`).join('')}</div>
  <label>频道 <select><option>文档</option><option>图片</option></select></label>
  <details><summary>操作</summary><button>归档</button></details></main>`

function install() {
  const env = Object.fromEntries(Object.entries(process.env).filter(([key]) => !/^npm_config_/i.test(key)))
  const npm = (cwd, ...args) => execFileSync('npm', [...args, '--offline', '--ignore-scripts', '--cache', join(folder, 'cache')], {
    cwd, env, encoding: 'utf8', timeout: 25000
  })
  const [tar] = JSON.parse(npm('dist', 'pack', '--json', '--pack-destination', folder))
  assert(tar.files.every(f => /^(packages\/|base\.css|viquard\.css|package\.json)/.test(f.path)))
  const filename = join(folder, tar.filename)
  writeFileSync(join(folder, 'package.json'), '{"private":true,"type":"module"}')
  npm(folder, 'install', '--no-audit', '--no-fund', filename)
  copyFileSync('tests/fixtures/consumer.mjs', join(folder, 'index.mjs'))
  copyFileSync(filename, resolve('dist', tar.filename))
  console.log('Installed private tarball', tar.filename, tar.size, 'bytes', tar.files.length, 'files')
}

// Resolve through the installed export map, independently of the small
// six-control bundle. This also catches missing transitive files in the tarball.
async function installedVariants() {
  const installed = createRequire(join(folder, 'package.json'))
  const entries = {
    basic: ['bindStepper','stepperMarkup'],
    nav: ['bindTree','searchBar','bindDetails','handoffMenu','bindConfirmation','bindEditSheet'],
    data: ['bindRetryAction','bindSuggestions','bindFileSelection','bindProgress','bindNotices','bindRecovery',
      'bindCollection','bindPageWindow','bindCollapsible','bindReorder','bindBoardTools']
  }
  for (const [name, api] of Object.entries(entries)) {
    const file = installed.resolve('@viquard/ui/components/' + name)
    const exports = await import(pathToFileURL(file).href)
    for (const key of api) assert.equal(typeof exports[key], 'function', name + '.' + key)
  }
  const css = readFileSync(installed.resolve('@viquard/ui/style.css'), 'utf8')
  for (const key of ['.vq-tree','.vq-edit-sheet','.vq-jobs','.vq-long-order','.vq-board']) {
    assert(css.includes(key), 'Missing installed variant style ' + key)
  }
  console.log('Verified installed component exports and variant CSS')
}

// Exercise the packed modules with three local, in-memory workflows.
// Keep the proposal readable on its own and its original script-src policy.
async function installedHosts() {
  const fixture = 'docs/design/fixtures/hosts.'
  const bindings = `
    import { bindAutoSize, bindTask, bindToolbar } from '@viquard/ui/components/data'
    import { toolbar } from '@viquard/ui/components/nav'
    const hostComponents = { bindAutoSize, bindTask, bindToolbar, toolbar }
  `
  const result = await build({
    absWorkingDir:folder, stdin:{contents:bindings + readFileSync(fixture+'js','utf8'),resolveDir:folder},
    bundle:true, minify:true, target:'es2017', charset:'utf8', write:false,
  })
  writeFileSync('dist/hosts.js',result.outputFiles[0].contents)
  copyFileSync(fixture+'html','dist/hosts.html')
}

const size = txt => gzipSync(txt, { level: 9 }).length
async function bundle(contents, optics = false) {
  const result = await build({
    absWorkingDir: folder, stdin: { contents, resolveDir: folder }, outfile: 'app.js', write: false,
    bundle: true, minify: true, target: 'es2017', charset: 'utf8', metafile: true
  })
  for (const file of Object.keys(result.metafile.inputs)) {
    assert(!/apps\/|\/data[./-]/.test(file), file)
    if (!optics) assert(!file.includes('/glass/'), file)
    assert(['<stdin>', 'index.mjs'].includes(file) || file.startsWith('node_modules/@viquard/ui/'), file)
  }
  const asset = ext => result.outputFiles.find(f => f.path.endsWith(ext))?.text
  return { css: asset('.css'), js: asset('.js') }
}
async function controls(name, tabs) {
  const { css, js } = await bundle(`
    import { mount } from './index.mjs'
    import { ${tabs} } from '@viquard/ui/components/nav'
    mount(${tabs})
  `)
  assert(size(css) <= limits.baseCss * 1024)
  console.log('Six-control gzip (bytes)', name, { js: size(js), css: size(css) })
  writeFileSync('dist/'+name+'.html', shell + `<style>${css}</style><main></main><script>${js}</script></body></html>`)
  return size(js)
}
try {
  install()
  await installedVariants()
  await installedHosts()
  const basic = await controls('base','baseTabs')
  const enhanced = await controls('enhanced','tabs')
  assert(basic <= limits.baseJs * 1024)
  assert(enhanced - basic <= limits.extraMotion * 1024)
  const { js } = await bundle(`
    import { createRenderer } from '@viquard/ui/glass'
    import { bindOptics } from '@viquard/ui/dom/optics'
    const host = new AbortController()
    const root = document.documentElement
    const enable = () => bindOptics(createRenderer, host.signal, () => { root.dataset.tier = 'L1' })
    root.dataset.tier = 'L2'
    if (enable() && enable()) throw Error('Duplicate renderer')
    window.addEventListener('pagehide', () => host.abort(), {once:true})
  `, true)
  assert(size(js) <= limits.extraOptics * 1024)
  console.log('Optional optics gzip (bytes)',size(js))
  writeFileSync('dist/optics.js', js)
  writeFileSync('dist/native.html', shell + native + '</body></html>')
} finally {
  rmSync(folder, { recursive: true, force: true })
}
