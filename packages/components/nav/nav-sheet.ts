import { word } from '../shared/copy.js'
import { dismissModal, travel } from '../../dom/presence.js'
import { surface } from '../../dom/surface.js'
import { control, decision, type ConfirmationOptions } from './nav-confirm.js'
import { finishFlight, grabSheet, land, rest, sheetOffset } from './nav-detent.js'

export interface EditSheetOptions extends Omit<ConfirmationOptions,'background'> {
  /** Compare the current draft with the last accepted value. */
  readonly dirty: () => boolean
  readonly reset: () => void
}

function revealField(fields: HTMLElement) {
  const target = document.activeElement
  if (!target || !fields.contains(target)) return
  const area = fields.getBoundingClientRect(), rect = target.getBoundingClientRect()
  if (rect.bottom > area.bottom - 8) fields.scrollTop += rect.bottom - area.bottom + 8
  else if (rect.top < area.top + 8) fields.scrollTop += rect.top - area.top - 8
}

/** Keep the user's detent separate from the temporary keyboard accommodation. */
function sheetGeometry(panel: HTMLDialogElement, signal: AbortSignal) {
  const fields = control(panel,'fields'), toggle = control<HTMLButtonElement>(panel,'expand')
  const port = window.visualViewport
  let full = false, keyboard = false, original = 0, width = 0, geometry = ''
  const apply = () => {
    panel.toggleAttribute('data-full',full || keyboard)
    toggle.setAttribute('aria-expanded',String(full || keyboard))
    toggle.setAttribute('aria-label',word(toggle,full || keyboard ? 'collapse' : 'expand',{},toggle.title || toggle.textContent || ''))
    toggle.disabled = keyboard
  }
  const settle = (expanded: boolean, from: number, speed = 0) => {
    if (!keyboard) full = expanded
    apply()
    land(panel,from,full || keyboard,speed)
  }
  const cancel = grabSheet(control(panel,'handle'),panel,signal,settle)
  const stop = () => { cancel(); rest(panel) }
  const fit = (event?: Event) => {
    if (!panel.open || panel.hasAttribute('data-leaving')) return
    const height = port?.height ?? innerHeight
    if (height <= 12) return
    if (width !== innerWidth) { original = innerHeight; width = innerWidth }
    original = Math.max(original,innerHeight)
    const compact = width <= 700
    keyboard = compact && original - height > 100 && (height < innerHeight || fields.contains(document.activeElement))
    const bottom = Math.max(0,innerHeight-height-(port?.offsetTop ?? 0))
    const next = [width,height,bottom,keyboard].join('/')
    if (event && geometry === next) return
    geometry = next
    stop()
    panel.toggleAttribute('data-compact',compact)
    if (compact) panel.style.removeProperty('transform-origin')
    panel.style.setProperty('--vq-view-height', (height - 12)+'px')
    panel.style.setProperty('--vq-bottom', bottom+'px')
    apply()
    // Decision already prices the initial surface and the window resize.
    if (event && event.currentTarget === port) surface(panel)
    revealField(fields)
  }
  toggle.addEventListener('click',() => {
    const start = sheetOffset(panel)
    cancel()
    panel.style.removeProperty('--vq-sheet-ease')
    settle(!full,start)
  }, {signal})
  window.addEventListener('resize',fit,{signal})
  port?.addEventListener('resize',fit,{signal})
  port?.addEventListener('scroll',fit,{signal})
  fields.addEventListener('focusin',() => revealField(fields),{signal})
  return { stop, enter() {
    full = false
    original = innerHeight
    fit()
    if (!panel.hasAttribute('data-compact')) return travel(panel,'panel',true)
    if (!panel.getAnimations) return
    panel.setAttribute('data-enter','')
    finishFlight(panel,panel.getAnimations().find(a => 'animationName' in a && a.animationName === 'vq-sheet-in'))
  } }
}

function draftGuard(panel: HTMLDialogElement, signal: AbortSignal, options: EditSheetOptions) {
  const form = control(panel,'editor'), prompt = control(panel,'discard-prompt')
  const resume = control(panel,'continue')
  const heading = panel.getAttribute('aria-labelledby')!
  let lastField: HTMLElement | undefined
  control(panel,'fields').addEventListener('focusin',e => {
    if (e.target instanceof HTMLElement) lastField = e.target
  }, {signal})
  const edit = () => {
    prompt.hidden = true
    form.hidden = false
    panel.setAttribute('aria-labelledby',heading)
  }
  const keep = () => {
    edit()
    const target = lastField?.isConnected ? lastField : control(panel,'cancel')
    target.focus({preventScroll:true})
    // Keep the grab handle and title at the sheet's true hit coordinates.
    // A new drag may start while the draft fields are still being revealed.
    travel(control(panel,'fields'),'list',true)
  }
  resume.addEventListener('click',keep,{signal})
  control(panel,'discard').addEventListener('click',() => {
    if (!panel.open || panel.hasAttribute('data-leaving')) return
    options.reset()
    dismissModal(panel,'discard')
  },{signal})
  return {
    reset() {
      edit()
      lastField = undefined
    },
    shouldClose() {
      if (!prompt.hidden) keep()
      else if (!options.dirty()) return true
      else {
        form.hidden = true
        prompt.hidden = false
        panel.setAttribute('aria-labelledby',control(panel,'discard-title').id)
        resume.focus({preventScroll:true})
        travel(prompt,'list',true)
      }
      return false
    }
  }
}

/** One native modal. The guard and editor share the same fields and focus scope. */
export function bindEditSheet(panel: HTMLDialogElement, signal: AbortSignal, options: EditSheetOptions) {
  const sheet = sheetGeometry(panel,signal)
  const guard = draftGuard(panel,signal,options)
  const outside = (e: MouseEvent) => {
    if (e.target !== panel) return false
    const rect = panel.getBoundingClientRect()
    return e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom
  }
  let startedOutside = false
  panel.addEventListener('pointerdown',e => { startedOutside = outside(e) },{signal})
  panel.addEventListener('click',e => {
    if (startedOutside && outside(e)) {
      startedOutside = false
      control(panel,'cancel').click()
    }
  },{signal})
  return decision(panel,signal,options,{
    enter() {
      options.reset()
      control(panel,'fields').scrollTop = 0
      sheet.enter()
    },
    leave() { sheet.stop(); guard.reset() },
    shouldClose: guard.shouldClose
  })
}
