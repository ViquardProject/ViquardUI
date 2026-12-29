import { word } from '../shared/copy.js'
import { dismissModal, stopSurface, travel } from '../../dom/presence.js'
import { surface } from '../../dom/surface.js'
import { returnTarget, type LayerSource } from './nav-handoff.js'

export interface ConfirmationOptions {
  readonly request: (signal: AbortSignal) => Promise<void>
  readonly success: () => void
  readonly waiting: string
  readonly error: string
  readonly retry: string
  /** Provide a persistent status for an operation that cannot be withdrawn. */
  readonly background?: (state: 'pending' | 'failed' | 'finished') => void
}

export function control<T extends HTMLElement = HTMLElement>(root: HTMLElement, name: string) {
  const target = root.querySelector<T>('[data-'+name+']')
  if (!target) throw new Error('Missing dialog control '+name)
  return target
}

export interface Presentation {
  readonly enter?: () => void
  readonly leave?: () => void
  readonly shouldClose?: () => boolean
}

class Decision {
  private source?: LayerSource
  private restore?: () => void
  private submit: HTMLButtonElement
  private cancel: HTMLButtonElement
  private status: HTMLElement
  private acceptLabel: string
  private cancelLabel: string
  private pending: AbortController | undefined
  private composing = false
  private detached = false

  constructor(private panel: HTMLDialogElement, private signal: AbortSignal,
    private options: ConfirmationOptions, private presentation: Presentation) {
    this.submit = control(panel,'submit')
    this.cancel = control(panel,'cancel')
    this.status = control(panel,'feedback')
    this.acceptLabel = this.submit.getAttribute('aria-label') ?? this.submit.textContent ?? ''
    this.cancelLabel = this.cancel.textContent ?? ''
    this.cancel.autofocus = true
    panel.addEventListener('compositionstart',() => { this.composing = true },{signal})
    panel.addEventListener('compositionend',() => { this.composing = false },{signal})
    panel.addEventListener('submit',e => {
      e.preventDefault()
      if (!this.composing) void this.send()
    },{signal})
    panel.addEventListener('cancel',e => {
      e.preventDefault()
      if (!this.composing) this.exit()
    },{signal})
    this.cancel.addEventListener('click',() => this.exit(),{signal})
    panel.addEventListener('close',() => {
      if (!panel.open) this.finish(true)
    },{signal})
    const resize = () => { if (panel.open) surface(panel) }
    window.addEventListener('resize',resize,{signal})
    signal.addEventListener('abort',() => {
      this.abort()
      this.finish(false)
      if (panel.open) panel.close()
    },{once:true})
  }

  open(source: LayerSource) {
    const {panel} = this
    if (this.signal.aborted || panel.open || this.detached) return
    if (this.source) this.finish(false)
    this.source = source
    this.restore = returnTarget(source)
    this.composing = false
    this.state('idle')
    panel.returnValue = ''
    const anchor = source.rect ?? source.trigger.getBoundingClientRect()
    panel.showModal()
    if (source.trigger.getAttribute('aria-haspopup') === 'dialog') source.trigger.setAttribute('aria-expanded','true')
    if (anchor.width && anchor.height) {
      const x = anchor.left + anchor.width/2 - panel.offsetLeft
      const y = anchor.top + anchor.height/2 - panel.offsetTop
      panel.style.transformOrigin = 'clamp(0px,'+x+'px,100%) clamp(0px,'+y+'px,100%)'
    } else panel.style.removeProperty('transform-origin')
    this.presentation.enter?.()
    surface(panel)
    this.cancel.focus({preventScroll:true})
  }

  private state(value: 'pending' | 'failed' | 'idle') {
    const busy = value === 'pending'
    const label = value === 'failed' ? this.options.retry : this.acceptLabel
    if (this.submit.hasAttribute('aria-label')) this.submit.setAttribute('aria-label',label)
    else this.submit.textContent = label
    this.submit.setAttribute('aria-disabled',String(busy))
    this.submit.setAttribute('aria-busy',String(busy))
    if (this.options.background) this.cancel.textContent = busy ? word(this.panel,'later',{},this.cancelLabel) : this.cancelLabel
    this.status.toggleAttribute('data-error',value === 'failed')
    this.status.textContent = busy ? this.options.waiting : value === 'failed' ? this.options.error : ''
    const body = this.panel.querySelector<HTMLElement>('[data-fields]')
    if (busy && body?.contains(document.activeElement)) this.submit.focus({preventScroll:true})
    if (body) body.inert = busy
    if (this.panel.open) surface(this.panel)
  }

  private async send() {
    if (!this.panel.open || this.panel.hasAttribute('data-leaving') || this.pending || this.submit.disabled) return
    if (this.submit.closest('[hidden],[inert]')) return
    const task = this.pending = new AbortController()
    this.state('pending')
    try {
      await this.options.request(task.signal)
    } catch {
      if (task !== this.pending) return
      this.pending = undefined
      if (this.detached) {
        this.detached = false
        this.options.background?.('failed')
      } else if (this.panel.open) {
        this.state('failed')
        this.submit.focus({preventScroll:true})
      }
      return
    }
    if (task !== this.pending || (!this.panel.open && !this.detached)) return
    this.pending = undefined
    if (!this.detached) dismissModal(this.panel,'confirmed')
    else this.options.background?.('finished')
    this.detached = false
    this.options.success()
  }

  private abort() {
    const task = this.pending
    this.pending = undefined
    task?.abort()
  }

  private exit() {
    if (!this.panel.open || this.panel.hasAttribute('data-leaving')) return
    if (this.pending && this.options.background) {
      this.detached = true
      this.options.background('pending')
    } else if (this.pending) {
      this.abort()
      this.state('idle')
    }
    if (this.presentation.shouldClose?.() !== false) dismissModal(this.panel,'cancel')
  }

  invalidate() {
    this.abort()
    this.detached = false
    dismissModal(this.panel,'invalid')
  }

  private finish(focus: boolean) {
    if (!this.detached) this.abort()
    this.presentation.leave?.()
    stopSurface(this.panel)
    this.panel.removeAttribute('data-leaving')
    const trigger = this.source?.trigger
    if (trigger?.getAttribute('aria-haspopup') === 'dialog') trigger.setAttribute('aria-expanded','false')
    delete this.source
    if (focus) this.restore?.()
    delete this.restore
  }
}

export function decision(panel: HTMLDialogElement, signal: AbortSignal,
  options: ConfirmationOptions, presentation: Presentation) {
  const controller = new Decision(panel,signal,options,presentation)
  return {
    open: (source: LayerSource) => controller.open(source),
    invalidate: () => controller.invalidate()
  }
}

/** Bind a labelled native dialog with a form. Only the host's acknowledgement closes it. */
export function bindConfirmation(panel: HTMLDialogElement, signal: AbortSignal, options: ConfirmationOptions) {
  return decision(panel,signal,options,{ enter: () => travel(panel,'alert',true) })
}
