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
  return button('more', text, `data-vq-icon="more" aria-label="${label}" aria-haspopup="menu" aria-controls="${id}" aria-expanded="false"`)
}

export function popup(id: string, label: string, children: string): string {
  return `<div hidden id="${id}" class="vq-float vq-nav-menu" role="menu" aria-label="${label}">${children}</div>`
}

export function command(symbol: string, label: string, key: string, attrs = ''): string {
  return `<button type="button" role="menuitem" tabindex="-1" data-value="${key}" ${attrs}>${icon(symbol, 18)}${label}</button>`
}

/** 使用片段路由，file:// 与同源浏览器都保留复制、后退和带修饰键打开。 */
export function routeLinks(root: HTMLElement, signal: AbortSignal, prefix: string,
  update: (key: string, focus: boolean) => void): void {
  const route = () => location.hash.startsWith('#' + prefix) ? location.hash.slice(prefix.length + 1) : ''
  let key = route()
  update(key, false)
  if (key) root.closest('.lab-card')?.scrollIntoView({ block: 'nearest' })
  root.addEventListener('click', event => {
    const link = event.target instanceof Element ? event.target.closest('a') : null
    if (!link || !link.hash.startsWith('#' + prefix) || event.defaultPrevented || event.button ||
      event.metaKey || event.shiftKey || event.ctrlKey || event.altKey || link.target || link.download) return
    event.preventDefault()
    if (link.hash !== location.hash) {
      try {
        history.pushState(null, '', link.hash)
      } catch {
        location.hash = link.hash
      }
    }
    key = link.hash.slice(prefix.length + 1)
    update(key, true)
  }, { signal })
  window.addEventListener('popstate', () => {
    const next = route()
    if (next !== key) update(next, root.contains(document.activeElement))
    key = next
  }, { signal })
}
