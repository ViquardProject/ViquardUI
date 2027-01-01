import { build } from 'esbuild'
import { gzipSync, brotliCompressSync, constants } from 'node:zlib'
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import assert from 'node:assert/strict'
import { sliderMarkup } from '../dist/packages/components/adjust.js'
import { compactDock as dock, compactTab as tab, rail } from '../dist/packages/tokens/geometry.js'
import { motion } from '../dist/packages/tokens/index.js'
import { gallery } from '../dist/apps/lab/gallery.js'
import { parseDesign } from '../dist/packages/dom/config.js'
import { alternatives } from '../dist/apps/lab/examples.js'
import { demos } from '../dist/apps/lab/demos.js'
import { packageLibrary } from './package.mjs'

const limits = JSON.parse(readFileSync('spec/budgets.json', 'utf8')).entryGzipKiB
const report = {}
const base = { bundle: true, write: false, minify: true, target: 'es2017', charset: 'utf8', metafile: true }
function measure(name, text, max) {
  const bytes = Buffer.byteLength(text)
  const gzip = gzipSync(text, { level: 9 }).length
  report[name] = { bytes, gzip, brotli6: brotliCompressSync(text, { params: { [constants.BROTLI_PARAM_QUALITY]: 6 } }).length }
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
  'packages/components/basic/contact', 'packages/components/basic/radiance', 'packages/components/crystal',
  'packages/components/fields', 'packages/components/surfaces', 'packages/components/collection','packages/components/basic/registered']
// Inert data is decoded only when an application example requests its cover.
const studio = path => readFileSync('assets/studio/' + path)
const covers = ['lake.webp','coast.webp','night.webp','sun.webp','hour.svg','motion.svg','homeward.svg'].map(file => {
  const [key,ext] = file.split('.')
  const mime = ext === 'svg' ? 'svg+xml' : 'webp'
  return `<script type="application/octet-stream" id="art-${key}">data:image/${mime};base64,${studio(file).toString('base64')}</script>`
})
const catalog = demos.map(({id,title,name}) => ({id, title, name, variant: alternatives.get(id)?.title}))
const config = parseDesign(JSON.parse(readFileSync('viquard.config.json', 'utf8')),new Set(catalog.map(c=>c.id)))
for (const [id, item] of Object.entries(config.components ?? {})) {
  if (item.variant && !alternatives.has(id)) throw new TypeError('No variant for '+id)
  if (item.copy && id==='C65' && Object.values(item.copy).some(label=>label.includes('|'))) throw new TypeError('C65 separator')
  // Factories validate structured data, including collisions after translating region names.
  const words = item.copy ?? {}
  demos.find(d=>d.id===id).translate?.(s=>Object.hasOwn(words,s) ? words[s] : s)
}
const embedded = JSON.stringify(config).replaceAll('<', '\\u003c')
writeFileSync('dist/components.json', JSON.stringify(catalog,null,2)+'\n')
const html = `<!-- ${readFileSync('LICENSE','utf8')} --><!-- ${studio('LICENSE-Phosphor')} -->${studio('phosphor.svg')}${gallery(demos)}${covers.join('')}`
const shell = await styles('gallery.css', [...library, 'apps/lab/shell', 'apps/lab/hero', 'apps/lab/chrome',
  'apps/lab/gallery-layout', 'apps/lab/playground', 'apps/lab/playground-editor'])
const interaction = await script('gallery.js', 'apps/lab/index.ts')
const engine = await script('optics', 'apps/lab/optical.ts', limits.extraOptics)
const page = `<!doctype html>
<html lang="zh-CN" data-tier="L0"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="color-scheme" content="light dark">
<link rel="icon" href="data:,">
<title>组件画廊 · Viquard UI</title>
<script type="application/json" id="lab-design">${embedded}</script>
<style>${shell}</style></head><body>${html}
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
  [...library.slice(0, 3), 'packages/components/nav/nav-base'], limits.baseCss))
packageLibrary()
const dockDemo = demos.find(demo => demo.id === 'C10')
const dockStyle = await styles('dock.css', [library[0], library[1], library[3], 'apps/lab/dock'])
const dockScript = await script('dock.js', 'apps/lab/dock.ts', limits.baseJs)
const preview = `<!doctype html><html lang="zh-CN" data-tier="L0"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>底部导航 · Viquard UI</title><link rel="icon" href="data:,">
<style>${dockStyle}</style></head><body>
<header><a class="vq-action" href="../index.html#C10">组件画廊</a><a class="vq-action" id="replay" href="controls-replay.html?component=dock" hidden>逐帧对照</a></header>
<main id="C10">${dockDemo.html}</main><script>${dockScript}</script></body></html>`
measure('dock.html', preview)
writeFileSync('dist/dock.html', preview)
writeFileSync('index.html', page)
writeFileSync('dist/Liquid-Glass-Components.html', page.replace('<html lang=', '<html data-components lang=')
  .replace('<title>组件画廊', '<title>Liquid Glass · 组件画廊'))
// Return to the enhanced component collection when the standalone lens closes.
writeFileSync('dist/Liquid-Glass.html', page.replace('<html lang=', '<html data-showcase data-components lang=')
  .replace('<title>组件画廊', '<title>Liquid Glass'))
writeFileSync('dist/size.json', JSON.stringify(report, null, 2) + '\n')
console.table(report)
