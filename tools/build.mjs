import { build } from 'esbuild'
import { gzipSync, brotliCompressSync } from 'node:zlib'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { sliderMarkup } from '../dist/packages/components/adjust.js'
import { dock, tab, rail } from '../dist/packages/tokens/geometry.js'
import { motion } from '../dist/packages/tokens/index.js'
import { gallery } from '../dist/apps/lab/gallery.js'
import { demos } from '../dist/apps/lab/demos.js'
import { nativeCard, nativeStyle } from './native.mjs'
import { packageLibrary } from './package.mjs'

const limits = JSON.parse(readFileSync('spec/budgets.json', 'utf8')).entryGzipKiB
const report = {}
const base = { bundle: true, write: false, minify: true, target: 'es2017', charset: 'utf8', metafile: true }
function measure(name, text, max) {
  const bytes = Buffer.byteLength(text)
  const gzip = gzipSync(text, { level: 9 }).length
  report[name] = { bytes, gzip, brotli: brotliCompressSync(text).length }
  if (max) assert.ok(gzip <= max * 1024, `${name} gzip ${gzip} > ${max} KiB`)
}

async function script(name, entry, limit) {
  const result = await build({ ...base, entryPoints: [entry], format: 'iife' })
  const files = Object.keys(result.metafile.inputs)
  if (name !== 'optics') assert(!files.some(f => f.includes('/glass/') || f.includes('/optical.')))
  const js = result.outputFiles[0].text
  assert(!/<\/script/i.test(js))
  measure(name, js, limit)
  return js
}

async function styles(name, inputs, limit) {
  const declarations = Object.entries(motion).map(([key, value]) => `--vq-${key}:${value.ms}ms`)
  for (const [name, geometry] of Object.entries({ dock, tab, rail })) {
    for (const [key,value] of Object.entries(geometry)) declarations.push('--vq-' + name + '-' + key + ':' + value)
  }
  const css = inputs.map(path => `@import "./${path}.css";`).join('\n')
  const result = await build({ ...base, stdin: { contents: css, loader: 'css', resolveDir: process.cwd() } })
  const content = result.outputFiles[0].text
  // The minimal consumer only needs motion and geometry defaults it actually reads.
  const used = new Set(content.match(/--vq-[\w-]+/g))
  const defaults = name === 'base.css'
    ? declarations.filter(value => used.has(value.split(':')[0]))
    : declarations
  const text = ':root{' + defaults.join(';') + '}' + content
  measure(name, text, limit)
  return text
}

const library = ['packages/tokens/theme', 'packages/components/basic', 'packages/components/adjust',
  'packages/components/nav', 'packages/components/data', 'packages/components/basic/chips',
  'packages/components/basic/contact', 'packages/components/basic/frost', 'packages/components/frost']
// Inert data is decoded only when an application example requests its cover.
const studio = path => readFileSync('assets/studio/' + path)
const covers = ['coast.webp','night.webp','sun.webp','hour.svg','motion.svg','homeward.svg'].map(file => {
  const [key,ext] = file.split('.')
  const mime = ext === 'svg' ? 'svg+xml' : 'webp'
  return `<script type="application/octet-stream" id="art-${key}">data:image/${mime};base64,${studio(file).toString('base64')}</script>`
})
const html = `<!-- ${studio('LICENSE-Phosphor')} -->${studio('phosphor.svg')}${gallery(demos, nativeCard)}${covers.join('')}`
const shell = await styles('gallery.css', [...library, 'apps/lab/shell', 'apps/lab/hero'])
const interaction = await script('gallery.js', 'apps/lab/index.ts')
const engine = await script('optics', 'apps/lab/optical.ts', limits.extraOptics)
const page = `<!doctype html>
<html lang="zh-CN" data-tier="L0"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="data:,">
<title>组件画廊 · Viquard UI</title>
<style>${shell}</style>${nativeStyle}</head><body>${html}
<script type="application/octet-stream" id="lab-engine">${Buffer.from(engine).toString('base64')}</script>
<script>${interaction}</script></body></html>`
measure('index.html', page)
mkdirSync('dist', { recursive: true })
const css = await styles('library.css', library)
writeFileSync('dist/viquard.css', css)
const replay = await script('replay.js', 'apps/lab/replay.ts')
const seek = sliderMarkup({label:'逐帧定位', compact:true, value:0, max:1}).replace('type="range"','type="range" id="seek"')
const template = readFileSync('tools/replay-view.html', 'utf8')
  .replace('/* COMPONENT STYLES */', () => css)
  .replace('/* COMPONENT SCRIPT */', () => replay)
  .replace('<!-- SHARED SEEK -->', () => seek)
writeFileSync('dist/replay-template.html', template)
writeFileSync('dist/base.css', await styles('base.css',
  [...library.slice(0, 3), 'packages/components/nav/nav-base', 'packages/components/basic/frost'], limits.baseCss))
packageLibrary()
const dockDemo = demos.find(demo => demo.id === 'C10')
const dockStyle = await styles('dock.css', [library[0], library[1], library[3], 'packages/components/basic/frost', 'packages/components/frost', 'apps/lab/dock'])
const dockScript = await script('dock.js', 'apps/lab/dock.ts', limits.baseJs)
const preview = `<!doctype html><html lang="zh-CN" data-tier="L0"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>底部导航 · Viquard UI</title><link rel="icon" href="data:,">
<style>${dockStyle}</style>${nativeStyle}</head><body>
<header><a class="vq-action" href="../index.html#C10">组件画廊</a><a class="vq-action" id="replay" hidden>逐帧对照</a></header>
<main id="C10">${dockDemo.html}${nativeCard('C10')}</main><script>${dockScript}</script></body></html>`
measure('dock.html', preview)
writeFileSync('dist/dock.html', preview)
writeFileSync('index.html', page)
writeFileSync('dist/size.json', JSON.stringify(report, null, 2) + '\n')
console.table(report)
