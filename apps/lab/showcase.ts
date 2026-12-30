import { glassUnion, unionMenu } from '../../packages/components/nav.js'
import { anchorMorph } from '../../packages/dom/morph.js'
import { dismissModal, modalExit, travel } from '../../packages/dom/presence.js'
import { seatCurve } from '../../packages/tokens/timing.js'
import { motionAllowed, watchMotion } from '../../packages/dom/preferences.js'
import { requestFrame, cancelFrame } from '../../packages/dom/scheduler.js'
import { icon, glyph } from './icons.js'
import { plate, plates } from './plates.js'
import type { Snapshot } from './bridge.js'

const get = (id: string) => document.getElementById('lab-' + id)!
const root = document.documentElement

function shell() {
  const dialog = document.createElement('dialog')
  dialog.id = 'lab-viewer'
  dialog.setAttribute('aria-label','Liquid Glass')
  dialog.innerHTML = `<div class="ex-head">
    <button id="lab-exit" class="ex-pane" autofocus>${icon('chevron-left',19)}<span>组件画廊</span></button>
    <div class="ex-pane ex-modes" role="group" aria-label="玻璃效果">
      ${['通透','标准','融合'].map((name,i) => `<button data-mode="${i}">${name}</button>`).join('')}
    </div></div>
    <div id="lab-duo" class="vq-union" role="group" aria-label="融合演示">
      <button type="button" class="vq-action" data-primary aria-label="切换分合">${glyph('waveform',46)}</button>
      <button type="button" class="vq-action" aria-haspopup="menu" aria-label="选择背景"
        aria-controls="lab-plate-menu" aria-expanded="false">${glyph('dots-three',50)}</button>
    </div>
    <div hidden class="vq-float vq-union-menu"><div id="lab-plate-menu" role="menu" aria-label="选择背景">
      ${plates.map((name,i)=>`<button type="button" class="vq-action" tabindex="-1" role="menuitem"
        data-value="${i}">${icon('image',18)}<span>${name}</span></button>`).join('')}</div></div>
    <div class="ex-bottom">
      <span id="lab-hint"></span>
      <button id="lab-detail" class="ex-pane" hidden></button>
      <div class="ex-controls">
        <button class="ex-pane" id="lab-letter" data-vq-tip="显示或隐藏文字" aria-label="文字" aria-pressed="true">Aa</button>
        <div class="ex-pane ex-plates" role="group" aria-label="背景">
          ${plates.map((name,i)=>`<button data-plate="${i}" aria-label="${name}" data-vq-tip="${name}"><span></span></button>`).join('')}
        </div>
        <button class="ex-pane" id="lab-restart" data-vq-tip="复位" aria-label="复位">${icon('rotate',22)}</button>
      </div>
    </div>`
  document.body.append(dialog)
  return dialog
}

function material(scene: Snapshot, update: () => void, signal: AbortSignal) {
  let frame = 0
  function stop() {
    cancelFrame(frame)
    frame = 0
  }
  signal.addEventListener('abort',stop,{once:true})
  return (target: number) => {
    stop()
    const start = performance.now(), from = scene.diffusion
    function tick(now: number) {
      const t = motionAllowed() ? Math.max(0,Math.min(1,(now-start)/260)) : 1
      if (!scene.host.closest('dialog[open]')) return
      scene.diffusion = from+(target-from)*t*t*(3-2*t)
      update()
      if (t < 1 && target !== from) frame = requestFrame(tick)
    }
    tick(start)
  }
}

function quality(view: HTMLDialogElement, signal: AbortSignal) {
  const detail = get('detail'), status = get('state')
  function render() {
    const assist = get('optics').getAttribute('aria-disabled') === 'true'
    detail.hidden = root.dataset.tier === 'L2'
    detail.toggleAttribute('disabled',assist)
    detail.textContent = assist ? '辅助显示已生效' :
      (root.dataset.tier === 'L1' ? '轻量玻璃' : '基础显示') + ' · 启用增强光学'
  }
  detail.addEventListener('click',() => get('optics').click(),{signal})
  const watch = new MutationObserver(() => { if (view.open) render() })
  watch.observe(status,{childList:true})
  signal.addEventListener('abort',() => watch.disconnect(),{once:true})
  return render
}

function attachPlates(view:HTMLDialogElement,art:HTMLElement,signal:AbortSignal,
  texture:()=>number,setImage:(url:string)=>void) {
  const refresh=()=>{
    for(const node of view.querySelectorAll<HTMLButtonElement>('[data-plate]')) {
      node.querySelector('span')!.style.backgroundImage='url("' + plate(Number(node.dataset.plate),1) + '")'
    }
  }
  const current=()=>{ if(view.open)setImage(plate(texture(),art.clientWidth/Math.max(1,art.clientHeight))) }
  const observer=new MutationObserver(()=>{ if(view.open) {refresh();current()} })
  observer.observe(root,{attributeFilter:['data-theme']})
  window.addEventListener('resize',current,{signal})
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true})
  return refresh
}

function changeGlass(view:HTMLDialogElement,signal:AbortSignal) {
  let active:Animation|undefined
  const clear=()=>{active?.cancel();active=undefined}
  signal.addEventListener('abort',clear,{once:true})
  view.addEventListener('close',clear,{signal})
  view.addEventListener('pointerdown',e=>{if((e.target as Element).closest('#lab-lens,#lab-duo'))clear()},{signal})
  return (mode:number)=>{
    const prior=view.dataset.mode
    const next=String(mode)
    if(!prior || (prior==='2')===(next==='2') || !view.animate || !motionAllowed()) {
      view.dataset.mode=next
      return
    }
    const lens=get('lens'),duo=get('duo')
    const from=(prior==='2'?duo:lens).getBoundingClientRect()
    clear()
    view.dataset.mode=next
    const target=next==='2'?duo:lens
    const to=target.getBoundingClientRect()
    if(!to.width || !from.width)return
    const dx=from.x-to.x+(from.width-to.width)/2,dy=from.y-to.y+(from.height-to.height)/2
    const w=from.width/to.width,h=from.height/to.height
    // Keep the original transform used by the lens for direct manipulation.
    active=target.animate([{transform:'translate('+dx+'px,'+dy+'px) scale('+w+','+h+')',opacity:.58},
      {transform:'none',opacity:1}],{duration:347,easing:seatCurve,composite:'add'})
    active.id='vq-glass-transfer'
    watchMotion(active)
  }
}

function controls(view: HTMLDialogElement, scene: Snapshot, signal: AbortSignal,
  setImage: (url:string) => void, update: () => void, reset: () => void) {
  const art = scene.image.parentElement!, pair = get('duo'), letter = get('letter')
  const split = glassUnion(pair,signal,{background:scene.image,bounds:art})
  const status = quality(view,signal)
  const soften = material(scene,update,signal)
  const menu = unionMenu(pair,view.querySelector('.vq-union-menu')!,signal,key => background(Number(key)))
  let texture = 0, mode = 0
  const refresh=attachPlates(view,art,signal,()=>texture,setImage)
  const transfer=changeGlass(view,signal)
  const press = (name:string,index:number) => {
    for (const node of view.querySelectorAll('button[data-' + name + ']')) {
      node.setAttribute('aria-pressed',String(node.getAttribute('data-'+name) === String(index)))
    }
  }
  function letters() {
    const visible = letter.getAttribute('aria-pressed') === 'true' && mode !== 2
    art.toggleAttribute('data-grid',!visible)
    scene.revision++
    update()
  }
  function background(i: number) {
    texture = i
    press('plate',i)
    setImage(plate(i,art.clientWidth/Math.max(1,art.clientHeight)))
    letter.setAttribute('aria-pressed',String(i !== 3))
    letters()
  }
  function choose(i: number) {
    if (menu.isOpen()) menu.close()
    const joined = i === 2
    transfer(mode=i)
    press('mode',i)
    letter.toggleAttribute('disabled',joined)
    get('hint').textContent = joined ? '拖动波形，轻点切换分合' : '拖动镜片，观察边缘的光线变化'
    if (art.hasAttribute('data-grid') !== (joined || letter.getAttribute('aria-pressed') !== 'true')) letters()
    if (joined) scene.diffusion = 0
    soften(Number(i === 1))
  }
  pair.querySelector('button')!.addEventListener('click',()=>split(!pair.hasAttribute('data-split')),{signal})
  letter.addEventListener('click',() => {
    letter.setAttribute('aria-pressed',String(letter.getAttribute('aria-pressed') !== 'true'))
    letters()
  },{signal})
  for (const node of view.querySelectorAll<HTMLButtonElement>('[data-plate]')) {
    const i = Number(node.dataset.plate)
    node.addEventListener('click',()=>background(i),{signal})
  }
  for (const node of view.querySelectorAll<HTMLButtonElement>('button[data-mode]')) {
    node.addEventListener('click',()=>choose(Number(node.dataset.mode)),{signal})
  }
  get('restart').addEventListener('click',()=>{ split(false); reset() },{signal})
  return () => { refresh(); split.scrub(0); background(0); choose(0); reset(); status() }
}

export function showcase(scene: Snapshot, signal: AbortSignal, setImage: (url:string) => void,
  update: () => void, locate: (u:number,v:number) => void) {
  const art = scene.image.parentElement!
  const reference = art.nextElementSibling!
  let view: HTMLDialogElement | undefined, start: (() => void) | undefined
  let saved: { hidden:boolean, grid:boolean, src:string, tier:string, free:boolean, u:number, v:number }
  const free = get('free')
  function close() {
    root.removeAttribute('data-viewer-open')
    const {hidden,grid,src,tier,u,v} = saved
    reference.before(art)
    art.hidden = hidden
    art.toggleAttribute('data-grid',grid)
    scene.diffusion = 0
    if (!saved.free) free.click()
    if (src) setImage(src)
    else for (const el of art.querySelectorAll('img')) el.removeAttribute('src')
    if (tier === 'L1' && root.dataset.tier === 'L2') get('optics').click()
    locate(u,v)
  }
  function open(event?:Event) {
    if (view?.open || !window.HTMLDialogElement) return
    if (scene.detached) get('home').click()
    if (get('options').getAttribute('aria-expanded') === 'true') get('options').click()
    const {x,y,diameter,width,height} = scene
    saved = { hidden:!!art.hidden,grid:art.hasAttribute('data-grid'),src:scene.image.getAttribute('src') ?? '',
      tier:root.dataset.tier!,free:free.getAttribute('aria-pressed') === 'true',
      u:width ? (x+diameter/2)/width : .694,v:height ? (y+diameter/2)/height : .387 }
    if (!view) {
      view = shell()
      modalExit(view,signal)
      view.addEventListener('close',close,{signal})
      get('exit').addEventListener('click',()=>dismissModal(view!),{signal})
    }
    const source=event?.currentTarget
    anchorMorph(view,source instanceof Element?source:null)
    view.prepend(art)
    art.hidden = false
    view.showModal()
    root.setAttribute('data-viewer-open','')
    // A link or downloaded demonstration opens without a previous control.
    if (root.hasAttribute('data-showcase') || new URLSearchParams(location.search).get('specimen') === 'glass') {
      get('exit').blur()
    }
    if (!saved.free) free.click()
    if (saved.tier === 'L1') get('optics').click()
    start ??= controls(view,scene,signal,setImage,update,()=>locate(.599,.538))
    start()
    if (source) travel(view,'panel',true)
  }
  get('showcase').addEventListener('click',open,{signal})
  get('explore').addEventListener('click',open,{signal})
  return open
}
