// Keep only this control's previous key on the entry we are leaving. The
// destination fragment still owns focus, even when Back undoes a different
// control's action. Do not copy transient return data onto the new entry.
export function pushRoute(prefix: string, next: string, previous: string, origin?: string) {
  const hash = '#' + prefix + next
  if (location.hash === hash) return
  try {
    const { vqReturn: _, ...host } = history.state ?? {}
    history.replaceState({ ...host, vqReturn: { prefix, previous, origin } }, '')
    history.pushState(host, '', hash)
  } catch {
    location.hash = hash
    return
  }
  // pushState does not dispatch hashchange. Notify the directory without
  // manufacturing browser traversal events or reactivating other cards.
  window.dispatchEvent(new Event('vq-route'))
}

export function routeTarget(prefix: string) {
  const hash = location.hash
  const saved = history.state?.vqReturn
  const own = hash.startsWith('#' + prefix)
  if (!own && saved?.prefix !== prefix) return
  const value: string = own ? hash.slice(prefix.length + 1) : saved.previous
  const focus = own || !hash || hash === '#' + prefix.replace(/-$/, '')
  const origin: string | undefined = focus && saved?.prefix === prefix ? saved.origin : undefined
  return { value, focus, origin }
}
