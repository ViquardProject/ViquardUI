import { icon } from './icons.js'

export function part<T extends HTMLElement = HTMLElement>(root: HTMLElement, selector: string): T {
  const node = root.querySelector<T>(selector)
  if (!node) throw new Error('Missing navigation demo part ' + selector)
  return node
}

export function button(symbol: string, label: string, attrs = ''): string {
  return `<button type="button" class="vq-btn" ${attrs}>${symbol ? icon(symbol) : ''}${label ? '<span>'+label+'</span>' : ''}</button>`
}

export function menuButton(id: string, label: string, text = ''): string {
  return button('more', text, `aria-label="${label}" aria-haspopup="menu" aria-controls="${id}" aria-expanded="false"`)
}

export function popup(id: string, label: string, children: string): string {
  return `<div hidden id="${id}" class="vq-float vq-nav-menu" role="menu" aria-label="${label}">${children}</div>`
}

export function command(symbol: string, label: string, key: string, attrs = ''): string {
  return `<button type="button" role="menuitem" tabindex="-1" data-value="${key}" ${attrs}>${icon(symbol, 18)}${label}</button>`
}

export { routeLinks } from '../../packages/components/nav.js'
