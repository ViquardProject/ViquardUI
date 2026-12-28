export interface Demo {
  id: string
  title: string
  name: string
  html: string
  translate?(t:(word:string)=>string):string
  mount?(root: HTMLElement, signal: AbortSignal): void
  wide?: boolean
}
