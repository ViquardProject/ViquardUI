import type { SurfaceIcon } from './icons.js'

export type SurfaceKind = 'sheet' | 'actions' | 'commands' | 'share' | 'notifications' |
  'wizard' | 'carousel' | 'dial' | 'dock' | 'viewer' | 'accordion' | 'inspector'

export interface SurfaceItem {
  label: string
  detail?: string
  value?: string
  icon?: SurfaceIcon
  /** Image URL. Omit to use one of the included vector scenes. */
  image?: string
  alt?: string
  /** A wizard step can expose more than one choice. */
  choices?: readonly string[]
  destructive?: boolean
}

export interface SurfaceOptions {
  kind: SurfaceKind
  label: string
  description?: string
  items?: readonly SurfaceItem[]
  /** Zero-based initial selection, for the dock, carousel and accordion. */
  initial?: number
  /** Share Sheet text, also available when the clipboard API is unavailable. */
  shareText?: string
}

export interface SurfaceChange {
  kind: SurfaceKind
  action: string
  value: string
}

export function emit(root: HTMLElement, action: string, value: string) {
  const detail: SurfaceChange = { kind: root.dataset.vqSurface as SurfaceKind, action, value }
  root.dispatchEvent(new CustomEvent<SurfaceChange>('vq-surface-change', { bubbles: true, detail }))
}

export function part<T extends HTMLElement = HTMLElement>(root: HTMLElement, selector: string) {
  const node = root.querySelector<T>(selector)
  if (!node) throw new Error('Missing surface element ' + selector)
  return node
}

export function listen(root: HTMLElement, selector: string, signal: AbortSignal,
  action: (button: HTMLButtonElement, index: number) => void) {
  root.querySelectorAll<HTMLButtonElement>(selector).forEach((button, index) => {
    button.addEventListener('click', () => action(button,index), { signal })
  })
}

/** Geometry has settled. A host may refresh its projected backdrop once. */
export function settled(root:HTMLElement,signal:AbortSignal) {
  if(root.isConnected&&!signal.aborted) root.dispatchEvent(new Event('vq-surface-settled',{bubbles:true}))
}

/** The public entry point owns the dependency on adjust. */
export type InspectorSlider=(options:{
  name: 'radius'|'saturation'
  label: string
  entryLabel: string
  unit: string
  min: number
  max: number
  step: number
  value: number
})=>string
