import { pushRoute, routeTarget } from '../shared/route.js'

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
    const next = link.hash.slice(prefix.length + 1)
    pushRoute(prefix, next, key)
    key = next
    update(key, true)
  }, { signal })
  window.addEventListener('popstate', () => {
    const target = routeTarget(prefix)
    if (!target) return
    if (target.value !== key || target.focus) update(target.value, target.focus)
    key = target.value
  }, { signal })
}
