export interface Snapshot {
  host: HTMLElement
  skin: HTMLElement
  image: HTMLImageElement
  width: number
  height: number
  diameter: number
  strain: [number,number,number]
  contact: [number,number]
  diffusion: number
  tilt: number
  lift: number
  title: HTMLElement
  revision: number
  detached: boolean
  x: number
  y: number
}

export interface Model {
  draw(frame: Snapshot): void
  release(): void
}

export type Open = (failure: () => void, backing: import('../../packages/dom/optics.js').Backing) => Model

// The optional script registers once, synchronously, through a one-shot event.
// No mutable exports on window and no string evaluation.
export function loader(signal: AbortSignal) {
  let task: Promise<Open> | undefined
  return () => {
    if (task) return task
    task = new Promise<Open>((resolve, reject) => {
      const src = document.getElementById('lab-engine')!.textContent!.trim()
      const tag = document.createElement('script')
      let registered = false
      function register(event: Event) {
        registered = true
        resolve((event as CustomEvent<Open>).detail)
      }
      document.addEventListener('vq-optical-ready', register, { once: true, signal })
      function fail(message: string) {
        document.removeEventListener('vq-optical-ready', register)
        tag.remove()
        task = undefined
        reject(new Error(message))
      }
      tag.src = 'data:text/javascript;base64,' + src
      tag.onerror = () => fail('Optical script unavailable')
      tag.onload = () => {
        if (!registered) fail('Optical module missing')
        tag.remove()
      }
      document.head.append(tag)
    })
    return task
  }
}
