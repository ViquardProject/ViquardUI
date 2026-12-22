type DataEvents = HTMLElementEventMap & DocumentEventMap & WindowEventMap

/** 支持无法在事件选项中传递 AbortSignal 的浏览器。 */
export function listen<K extends keyof DataEvents>(
  signal: AbortSignal, node: HTMLElement | Window | Document,
  type: K, handler: (event: DataEvents[K]) => void,
): void {
  if (signal.aborted) return
  const listener = handler as EventListener
  node.addEventListener(type, listener)
  signal.addEventListener('abort', () => node.removeEventListener(type, listener), { once: true })
}
