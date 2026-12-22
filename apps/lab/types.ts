export interface Demo {
  id: string
  title: string
  name: string
  html: string
  mount?(root: HTMLElement, signal: AbortSignal): void
  wide?: boolean
}
