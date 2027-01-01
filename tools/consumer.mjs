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
  assert(tar.files.every(f => /^(packages\/|base\.css$|viquard\.css$|package\.json$|LICENSE$)/.test(f.path)))
  const filename = join(folder, tar.filename)
  writeFileSync(join(folder, 'package.json'), '{"private":true,"type":"module"}')
  npm(folder, 'install', '--no-audit', '--no-fund', filename)
  assert.equal(readFileSync(join(folder,'node_modules/@viquard/ui/LICENSE'),'utf8'),readFileSync('LICENSE','utf8'))
  copyFileSync('tests/fixtures/consumer.mjs', join(folder, 'index.mjs'))
  copyFileSync(filename, resolve('dist', tar.filename))
  console.log('Installed private tarball', tar.filename, tar.size, 'bytes', tar.files.length, 'files')
}

// Resolve through the installed export map, independently of the small
// six-control bundle. This also catches missing transitive files in the tarball.
async function installedVariants() {
  const installed = createRequire(join(folder, 'package.json'))
  const settings = await import(pathToFileURL(installed.resolve('@viquard/ui/config')).href)
  assert.equal(typeof settings.applyDesign, 'function')
  assert.equal(settings.parseDesign({version:1}).version, 1)
  const entries = {
    fields: ['fieldMarkup','bindFields'],
    surfaces: ['surfaceMarkup','bindSurface'],
    collection: ['collectionMarkup','bindCollection'],
    adjust: ['bindAdjust','sliderMarkup','switchMarkup','segmentsMarkup'],
    basic: ['bindStepper','stepperMarkup','bindChecks'],
    nav: ['bindTree','searchBar','bindDetails','handoffMenu','bindConfirmation','bindEditSheet','contrastRatio'],
    data: ['tagMarkup','tagsMarkup','bindTags','bindSteps','bindAlert','alertMarkup','descriptionsMarkup','bindDescriptions',
      'bindSelectField','bindWeekdays','weeklySchedule',
      'bindRetryAction','bindSuggestions','bindFileSelection','bindProgress','bindNotices','bindRecovery',
      'bindCollection','bindPageWindow','bindCollapsible','bindReorder','bindBoardTools']
  }
  for (const [name, api] of Object.entries(entries)) {
    const file = installed.resolve('@viquard/ui/components/' + name)
    const exports = await import(pathToFileURL(file).href)
    for (const key of api) assert.equal(typeof exports[key], 'function', name + '.' + key)
  }
  const css = readFileSync(installed.resolve('@viquard/ui/style.css'), 'utf8')
  for (const key of ['.vq-tag','.vq-steps','.vq-alert','.vq-descriptions','.vq-tree','.vq-edit-sheet','.vq-jobs','.vq-long-order','.vq-board']) {
    assert(css.includes(key), 'Missing installed variant style ' + key)
  }
  console.log('Verified installed component exports and variant CSS')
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
  assert(!js.includes('.vq-order button'), 'Unused lighting selectors in the small control bundle')
  console.log('Six-control gzip (bytes)', name, { js: size(js), css: size(css) })
  writeFileSync('dist/'+name+'.html', shell + `<style>${css}</style><main></main><script>${js}</script></body></html>`)
  return size(js)
}
try {
  install()
  await installedVariants()
  const form=await bundle(`
    import '@viquard/ui/style.css'
    import {bindFields,fieldMarkup} from '@viquard/ui/components/fields'
    import {applyDesign} from '@viquard/ui/config'
    const root=document.documentElement, host=document.querySelector('form')
    root.dataset.theme='light'
    const controller=new AbortController()
    applyDesign(root,{version:1,theme:'system',dark:{accent:'#aabbcc'},light:{accent:'#334455'}},controller.signal)
    host.innerHTML=fieldMarkup({kind:'code',label:'PIN',length:4},{})+'<button type="reset">Reset</button>'
    bindFields(host,controller.signal)
    document.querySelector('#dispose').onclick=()=>controller.abort()
  `,true)
  writeFileSync('dist/form.html',shell+'<style>'+form.css+'</style><form></form><button id="dispose">Dispose</button><script>'+form.js+'</script></body></html>')
  const gallery=await bundle(`
    import '@viquard/ui/style.css'
    import {bindGlassBackdrop,bindRadiance,bindSpecular} from '@viquard/ui/components/basic'
    import {bindOptics} from '@viquard/ui/dom/optics'
    import {createRenderer} from '@viquard/ui/glass'
    import {fieldMarkup,bindFields} from '@viquard/ui/components/fields'
    import {surfaceMarkup,bindSurface} from '@viquard/ui/components/surfaces'
    import {collectionMarkup,bindCollection} from '@viquard/ui/components/collection'
    const host=document.querySelector('main')
    document.documentElement.dataset.tier='L2'
    const {signal}=new AbortController()
    const image=document.createElement('canvas')
    const paint=image.getContext('2d')
    image.width=320; image.height=496
    const wash=paint.createLinearGradient(0,0,320,496)
    wash.addColorStop(0,'#8cdafa');wash.addColorStop(1,'#f9e0ff')
    paint.fillStyle=wash;paint.fillRect(0,0,320,496)
    host.className='vq-glass-host'
    host.style.backgroundImage='url('+image.toDataURL()+')'
    host.style.backgroundSize='100% 100%'
    host.style.padding='18px'
    host.innerHTML=fieldMarkup({kind:'rating',label:'评分',rating:3},{star:'{count} 星',score:'{count} / 5'})+
      surfaceMarkup({kind:'actions',label:'相册',items:[{label:'收藏',value:'star'}]},{open:'打开{label}操作表',cancel:'取消'})+
      surfaceMarkup({kind:'inspector',label:'海岸'},{title:'侧边检查器',name:'图片标题',close:'关闭',radius:'圆角',saturation:'饱和度',
        radiusUnit:' px',saturationUnit:'%',entry:'数值',reset:'还原',apply:'应用'})+
      collectionMarkup({kind:'sidebar',items:[{label:'相册',note:'周末'},{label:'地图',note:'公园'}]},
        {navigation:'工作区',expand:'展开侧栏',collapse:'收起侧栏'})
    bindFields(host,signal)
    bindSurface(host,signal)
    bindCollection(host,signal)
    bindSpecular(host,signal)
    bindRadiance(host,signal)
    bindGlassBackdrop(host,signal,{background:()=>image})
    bindOptics(createRenderer,signal,()=>{document.documentElement.dataset.tier='L1'})
  `,true)
  assert(gallery.css.includes('.vq-glass-host') && gallery.css.includes('.vc-work'))
  writeFileSync('dist/collection.html',shell+'<style>'+gallery.css+'</style><main></main><script>'+gallery.js+'</script></body></html>')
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
