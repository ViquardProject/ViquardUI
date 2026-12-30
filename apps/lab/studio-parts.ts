import { toolbar } from '../../packages/components/nav.js'
import { glyph } from './icons.js'
import { part, popup } from './nav-parts.js'

export const scenes = [
  ['music','音乐资料库','music-notes'],
  ['document','文稿编辑','file-text'],
  ['project','项目导航','code'],
  ['variants','尺寸与样式','sliders-horizontal'],
] as const

export function artwork(id: string) {
  return document.getElementById('art-' + id)!.textContent!
}

export function tool(id: string, name: string, symbol: string, attrs = '', label = '') {
  const icon = symbol === 'dots-three' ? ' data-vq-icon="more"' : ''
  return `<button type="button" class="vq-action" data-tool="${id}"${icon} data-vq-tip="${name}" aria-label="${name}" ${attrs}>${symbol ? glyph(symbol) : ''}${label}</button>`
}

export function group(priority: number, ...commands: string[]) {
  return `<div class="vq-toolgroup" data-priority="${priority}">${commands.join('')}</div>`
}

export function commands(id: string, name: string, rows: string) {
  return popup(id,name,rows).replace('vq-nav-menu','vq-nav-menu vq-commands')
}

export function row(id: string, name: string, icon: string, attrs = '', shortcut = '') {
  return `<button type="button" role="menuitem" tabindex="-1" data-value="${id}" ${attrs}>
    ${glyph(icon,18)}${name}${shortcut ? `<kbd>${shortcut}</kbd>` : ''}</button>`
}

export const disclosure = (id: string) => `aria-haspopup="menu" aria-controls="${id}" aria-expanded="false"`

export function strip(id: string, name: string, groups: string, attrs = '') {
  const pop = id + '-extras'
  return `<div id="${id}" class="vq-tools" role="toolbar" aria-label="${name}" ${attrs}>
    ${groups}${tool('extras','更多工具','dots-three','data-overflow hidden ' + disclosure(pop))}
    </div>${commands(pop,'更多工具','')}`
}

export function bindStrip(root: HTMLElement, id: string, signal: AbortSignal,
  choose: (name: string, button: HTMLButtonElement) => void) {
  const bar = part(root,'#' + id)
  const fit = toolbar(bar, signal, part(root,'#' + id + '-extras'))
  bar.addEventListener('click', e => {
    const button = e.target instanceof Element ? e.target.closest<HTMLButtonElement>('[data-tool]') : null
    if (!button || button.hasAttribute('data-overflow')) return
    choose(button.dataset.tool!,button)
  }, { signal })
  return fit
}

export function pressed(root: HTMLElement, id: string, state: boolean) {
  part(root,'[data-tool="' + id + '"]').setAttribute('aria-pressed',String(state))
}

export interface Scene {
  readonly html: string
  readonly tools: string
  readonly title: string
  readonly bind: (root: HTMLElement, signal: AbortSignal) => void
}
