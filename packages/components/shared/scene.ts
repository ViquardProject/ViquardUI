// Restricted to the host's explicitly registered artwork. Independent lenses
// share the read-only pixel cache, never a snapshot of their DOM or siblings.
export interface GlassScene {
  source:ImageData
  card:DOMRect
  crop:number
  zoom:number
}

const hosts=new WeakMap<HTMLElement,()=>GlassScene|undefined>()
export function registerScene(host:HTMLElement,read?:()=>GlassScene|undefined) {
  if(read)hosts.set(host,read)
  else hosts.delete(host)
}

export function registeredScene(node:HTMLElement) {
  const host=node.closest<HTMLElement>('.vq-glass-host')
  return host ? hosts.get(host)?.() : undefined
}
