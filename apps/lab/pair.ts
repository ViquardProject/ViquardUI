import { artwork } from './studio-parts.js'
import { bindAdjust, sliderMarkup } from '../../packages/components/adjust.js'
import { glassUnion, unionMenu } from '../../packages/components/nav.js'
import { glyph } from './icons.js'
import { part } from './nav-parts.js'
import { pairActions } from './pair-actions.js'
import type { Demo } from './types.js'

function command(key: string, symbol: string, label: string) {
  return `<button class="vq-action" type="button" tabindex="-1" role="menuitem"
    data-value="${key}"${key === 'archive' ? ' data-danger' : ''}>${glyph(symbol)}<span>${label}</span></button>`
}

const menu = `<div hidden class="vq-float vq-union-menu">
  <div id="vq-thread-menu" role="menu" aria-label="对话操作" lang="en">
    ${command('new','note-pencil','New Thread')}
    <div role="separator"></div>
    <div role="presentation" data-thread-context lang="zh-CN"></div>
    ${command('pin','push-pin','Pin')}
    ${command('rename','pencil-simple','Rename')}
    ${command('copy','copy','Copy thread ID')}
    ${command('archive','archive','Archive')}
    <div role="separator"></div>
    ${command('agents','robot','Subagents')}
    ${command('changes','git-branch','Changes')}
    ${command('files','folder','Files')}
  </div>
</div>`

const preview = `<div class="lab-pair">
  <div class="lab-pair-head">
    <img class="lab-pair-water" alt="" draggable="false" loading="lazy">
    <div class="lab-pair-name"><strong data-thread-title>研究网页端 Liquid Glass 实现</strong>
      <span data-thread-subtitle>本机 · Viquard UI</span></div>
    <span id="lab-pull-hint">拉动波形，松手回弹</span>
    <div class="vq-union" role="group" data-split aria-label="对话工具">
      <button type="button" class="vq-action" data-primary aria-describedby="lab-pull-hint" aria-label="融合按钮" title="融合按钮">${glyph('waveform',21)}</button>
      <button type="button" class="vq-action" aria-label="更多对话操作" title="更多对话操作"
        aria-haspopup="menu" aria-expanded="false" aria-controls="vq-thread-menu">${glyph('dots-three',24)}</button>
    </div>
    ${menu}
  </div>
  <div data-thread-body></div>
  <form hidden data-pair-edit>
    <input type="text" autocomplete="off" class="vq-field" maxlength="64" aria-label="对话标题">
    <button type="button" class="vq-btn" data-cancel>取消</button>
    <button type="submit" class="vq-btn vq-primary">完成</button>
  </form>
  <div class="lab-pair-note"><output data-thread-status></output>
    <button class="vq-action" type="button" data-pair-undo hidden>撤销</button></div>
  <div class="lab-pair-gap">
    <button type="button" class="vq-action" data-gap="0">融合</button>
    ${sliderMarkup({label:'玻璃分离程度',value:100,unit:'%',compact:true,trackAction:'seek'})}
    <button type="button" class="vq-action" data-gap="100">分离</button>
  </div>
</div>`

function spacing(root: HTMLElement, pair: HTMLElement, signal: AbortSignal) {
  const control = part<HTMLInputElement>(root,'[type=range]')
  const primary = part(root,'[data-primary]')
  const ends = root.querySelectorAll<HTMLElement>('[data-gap]')
  const background = part<HTMLImageElement>(root,'.lab-pair-water')
  background.src = artwork('coast')
  const reflect = () => {
    const label = pair.hasAttribute('data-split') ? '融合按钮' : '分离按钮'
    if (primary.title !== label) {
      primary.title = label
      primary.setAttribute('aria-label',label)
    }
    for (const el of ends) {
      const state = String(control.value === el.dataset.gap)
      if (el.getAttribute('aria-pressed') !== state) el.setAttribute('aria-pressed',state)
    }
  }
  function sync(progress: number) {
    const value = String(Math.round(progress*100))
    if (control.value !== value) {
      control.value = value
      control.dispatchEvent(new Event('vq-sync'))
    }
    reflect()
  }
  const split = glassUnion(pair,signal,{background,bounds:background,onPull:sync})
  const change = (open: boolean) => {
    split(open)
    sync(Number(open))
  }
  primary.addEventListener('click',() => change(!pair.hasAttribute('data-split')),{signal})
  for (const el of ends) el.addEventListener('click',() => change(el.dataset.gap === '100'),{signal})
  control.addEventListener('input',() => {
    split.scrub(control.valueAsNumber / 100)
    reflect()
  },{signal})
  reflect()
}

export const pairDemo: Demo = {
  id: 'C37', title: '对话工具', name: 'Liquid Glass', wide: true, html: preview,
  mount(root,signal) {
    const pair = part(root,'.vq-union')
    bindAdjust(root,signal)
    spacing(root,pair,signal)
    unionMenu(pair,part(root,'.vq-union-menu'),signal,pairActions(root,signal))
  },
}
