import { afterReset, watchState } from './basic/form-state.js'
import { repeatButton, restoreStep, stepCeiling } from './basic/stepper.js'
import { flipGroup } from '../dom/morph.js'
import { roll, pickRadio, shrinkChip } from './basic/swap.js'
export { bindGlassBackdrop,type GlassSource,type GlassPlane } from './basic/registered.js'
export { facet, backdropLens } from './basic/facet.js'
export { radiance as bindRadiance } from './basic/radiance.js'
import { contactFlex } from './basic/flex.js'
import { registerChips } from './basic/chips.js'
import { localPixels } from '../tokens/budget.js'
import { requestFrame, cancelFrame } from '../dom/scheduler.js'
import { interruption, glassAllowed as allowLight } from '../dom/preferences.js'
import { motion } from '../tokens/index.js'

function button(root: HTMLElement, action: string) {
  const target = root.querySelector<HTMLButtonElement>(`[data-action="${action}"]`)
  if (!target) throw new Error(`Missing ${action} button`)
  return target
}

export function bindToggle(root: HTMLElement, signal: AbortSignal) {
  const buttons = root.querySelectorAll<HTMLButtonElement>('button[aria-pressed]')
  for (const item of buttons) {
    item.addEventListener('click', () => {
      item.setAttribute('aria-pressed', String(item.getAttribute('aria-pressed') !== 'true'))
    }, { signal })
  }
}

export function bindChips(root: HTMLElement, signal: AbortSignal) {
  registerChips(root,signal)
  const move=flipGroup(root,signal)
  bindToggle(root, signal)
  for (const remove of root.querySelectorAll<HTMLButtonElement>('[data-remove]')) {
    remove.addEventListener('click', () => {
      const chip = remove.parentElement!
      const group = chip.closest<HTMLElement>('[role=group]') ?? root
      let next = chip.nextElementSibling, previous = chip.previousElementSibling
      shrinkChip(chip,signal)
      move(()=>Array.from(root.querySelectorAll('.vq-chip')),()=>chip.remove())
      // 同距时优先后一个标签。样式隐藏或祖先不可聚焦时继续找。
      while (next || previous) {
        for (const sibling of [next, previous]) {
          const target = sibling?.querySelector<HTMLButtonElement>('button[aria-pressed]')
          if (!target || target.closest(':disabled,[hidden],[inert],[aria-hidden=true],[aria-disabled=true]')) continue
          target.focus()
          if (target.matches(':focus')) return
        }
        next = next?.nextElementSibling ?? null
        previous = previous?.previousElementSibling ?? null
      }
      if (!group.hasAttribute('tabindex')) group.tabIndex = -1
      group.focus()
    }, { signal })
  }
}

// 原生输入保留键盘和组字。宿主可为指针显式开启长按连调。
export function bindStepper(root: HTMLElement, signal: AbortSignal, options: { repeat?: boolean } = {}) {
  if (signal.aborted) return
  const input = root.querySelector<HTMLInputElement>('input[type=number]')
  if (!input) throw new Error('Missing numeric field')
  const down = button(root, 'down')
  const up = button(root, 'up')
  let composing = false
  const blocked = () => composing || input.matches(':disabled') || input.readOnly || input.step.toLowerCase() === 'any'
  let upper = stepCeiling(input)
  let last = input.valueAsNumber
  if (!input.validity.valid || !Number.isFinite(last)) throw new RangeError('Invalid initial value')

  function sync() {
    const n = input!.valueAsNumber
    down.setAttribute('aria-disabled', String(blocked() || n <= Number(input!.min || -Infinity)))
    up.setAttribute('aria-disabled', String(blocked() || n >= upper))
  }

  function commit() {
    if (!input!.validity.valid || !Number.isFinite(input!.valueAsNumber)) restoreStep(input!,last)
    last = input!.valueAsNumber
    sync()
  }

  function step(direction: number) {
    if (blocked()) return
    commit()
    const before = last
    input!.stepUp(direction)
    if (before === input!.valueAsNumber) return
    roll(input!,direction,signal)
    input!.dispatchEvent(new Event('input', { bubbles: true }))
    input!.dispatchEvent(new Event('change', { bubbles: true }))
  }

  const stops = options.repeat ? [
    repeatButton(down, signal, () => step(-1), blocked),
    repeatButton(up, signal, () => step(1), blocked),
  ] : []
  function stop() { for (const cancel of stops) cancel() }
  input.addEventListener('compositionstart', () => { composing = true; stop(); sync() }, { signal })
  input.addEventListener('compositionend', () => { composing = false; sync() }, { signal })
  input.getRootNode().addEventListener('reset', event => {
    if (event.target === input.form) stop()
  }, { signal, capture: true })
  down.addEventListener('click', () => step(-1), { signal })
  up.addEventListener('click', () => step(1), { signal })
  input.addEventListener('input', sync, { signal })
  input.addEventListener('change', commit, { signal })
  input.addEventListener('blur', commit, { signal })
  watchState([input], signal, () => {
    upper = stepCeiling(input)
    if (!composing && input.valueAsNumber === last && !input.validity.valid) commit()
    else sync()
  })
  afterReset([input], signal, commit)
  sync()
}

export function bindChecks(root: HTMLElement, signal: AbortSignal) {
  if (signal.aborted) return
  const all = root.querySelector<HTMLInputElement>('input[data-all]')
  if (!all) throw new Error('Missing group control')
  const list = Array.from(root.querySelectorAll<HTMLInputElement>('input[data-choice]'))
  let disabledByGroup = false
  signal.addEventListener('abort', () => { if (disabledByGroup) all.disabled = false }, {once:true})
  const sync = () => {
    const enabled = list.filter(item => !item.matches(':disabled'))
    // Restore only the state owned by this group, preserving an explicit host lock.
    if (!enabled.length && !all.disabled) all.disabled = disabledByGroup = true
    if (enabled.length && disabledByGroup) all.disabled = disabledByGroup = false
    const count = enabled.filter(item => item.checked).length
    all.checked = count === enabled.length && count > 0
    all.indeterminate = count > 0 && count < enabled.length
  }
  pickRadio(root,signal)
  all.addEventListener('change', () => {
    if (all.matches(':disabled')) return sync()
    const checked = all.checked
    for (const item of list) {
      if (item.matches(':disabled') || item.checked === checked) continue
      item.checked = checked
      item.dispatchEvent(new Event('input', { bubbles: true }))
      item.dispatchEvent(new Event('change', { bubbles: true }))
    }
    sync()
  }, { signal })
  for (const item of list) item.addEventListener('change', sync, { signal })
  watchState(list, signal, sync)
  afterReset([all, ...list], signal, sync)
  sync()
}

const compact = '.vq-action,.vq-swatch,.vq-color,.vq-select,.vq-search-field,[data-vq-elastic]'
const surfaces = [
  compact,
  '.vq-btn', '.vq-step', '.vq-chip', '.vq-checks label', '.vq-format .vq-data-icon', '.vq-data-list label',
  '.vq-data-action', '.vq-password button', '.vq-order button', '.vq-table button',
].join(',')

// 只在仍有接触或高光时关注档位变化，避免空闲时响应页面上别的属性变更。
function watchSettings(reset: () => void) {
  const observer = interruption(reset,allowLight)
  return {
    start() {
      observer.start()
      document.addEventListener('scroll', reset, { capture: true, passive: true })
    },
    stop() {
      observer.disconnect()
      document.removeEventListener('scroll', reset, true)
    },
  }
}

function hit(point: PointerEvent, root: HTMLElement): HTMLElement | null {
  if (!point.isPrimary || !(point.target instanceof Element)) return null
  if (point.target.closest(':disabled,[aria-disabled=true],[aria-busy=true],[data-union-hold]')) return null
  const node = point.target.closest<HTMLElement>(surfaces)
  return node && root.contains(node) ? node : null
}

function clearLight(surface: HTMLElement | null): void {
  if (!surface) return
  surface.style.removeProperty('--vq-light-at')
  surface.removeAttribute('data-vq-lit')
  surface.removeAttribute('data-vq-optic')
}

// 只读装饰面的矩形。表单内容、选区及业务状态不进入光照计算。
function illuminate(surface: HTMLElement, point: Pick<PointerEvent,'clientX'|'clientY'>,
  box = surface.getBoundingClientRect()): void {
  if (!box.width || !box.height) return
  // Only the active control may sample a backdrop. Include the one-pixel inset and blur halo.
  const cost = (box.width + 20) * (box.height + 20) * devicePixelRatio ** 2
  const glass = surface.matches('.vq-btn:not(.vq-nav-list *),.vq-chip,.vq-step,.vq-select,.vq-color,.vq-search-field')
  surface.toggleAttribute('data-vq-optic', glass && cost <= localPixels.highlight && document.documentElement.dataset.tier === 'L2')
  const x = Math.max(0, Math.min(1, (point.clientX - box.left) / box.width))
  const y = Math.max(0, Math.min(1, (point.clientY - box.top) / box.height))
  const at = Math.round(x * 100) + '% ' + Math.round(y * 100) + '%'
  if (surface.style.getPropertyValue('--vq-light-at') === at) return
  surface.style.setProperty('--vq-light-at', at)
  if (!surface.hasAttribute('data-vq-lit')) surface.setAttribute('data-vq-lit', '')
}

/** Hover is frame-coalesced. A deliberate pull carries its own cached light geometry. */
export function bindSpecular(root: HTMLElement, signal: AbortSignal): void {
  if (signal.aborted) return
  let lit: HTMLElement | null = null
  let target: HTMLElement | null = null
  let sample: PointerEvent | undefined
  let frame: number | undefined
  const settings = watchSettings(reset)
  const flex = contactFlex(root,signal,light,reset)

  function reset() {
    if (lit) settings.stop()
    if (frame !== undefined) cancelFrame(frame)
    frame = undefined
    sample = undefined
    clearLight(lit)
    target = lit = null
  }

  function paint() {
    frame = undefined
    const point = sample
    sample = undefined
    if (!point || !target || !root.contains(target) || !allowLight()) return reset()
    light(target,point)
  }

  function light(node: HTMLElement, point: Pick<PointerEvent,'clientX'|'clientY'>, box?: DOMRect) {
    illuminate(node,point,box)
    if (!lit) settings.start()
    if (node !== lit) clearLight(lit)
    lit = node
  }

  function queue(event: PointerEvent) {
    if (!event.isPrimary) return
    if (flex.active()) return
    if (document.documentElement.dataset.tier === 'L0') return reset()
    // Sliders, list grips and dividers own their drag feedback. Never
    // queue a second animation frame or read their geometry here.
    target = hit(event, root)
    if (!target || !allowLight()) return reset()
    if (event.type === 'pointerdown') flex.press(target,event)
    sample = event
    if (frame === undefined) frame = requestFrame(paint)
  }

  attachLights(root, signal, queue, reset, () => target)
  signal.addEventListener('abort', () => {
    reset()
    root.classList.remove('vq-liquid')
  }, { once: true })
}

function attachLights(root: HTMLElement, signal: AbortSignal, queue: (event: PointerEvent) => void,
  reset: () => void, current: () => HTMLElement | null) {
  root.classList.add('vq-liquid')
  window.addEventListener('blur', reset, { signal })
  for (const type of ['pointermove', 'pointerdown', 'pointerenter'] as const) {
    root.addEventListener(type, queue, { signal, passive: true })
  }
  bindPulse(root, signal)
  for (const type of ['pointerleave', 'pointercancel'] as const) {
    root.addEventListener(type, reset, { signal, passive: true })
  }
  root.addEventListener('pointerup', event => {
    if (event.pointerType !== 'mouse') reset()
  }, { signal, passive: true })
  root.addEventListener('pointerout', event => {
    const target = current()
    if (target && event.isPrimary && !(event.relatedTarget instanceof Node && target.contains(event.relatedTarget))) reset()
  }, { signal, passive: true })
}

// 保留原生按键与指针语义。移出或滚动取消时直接复原，不抢占拖动捕获。
function trackPress(node: HTMLElement, start: PointerEvent | KeyboardEvent, signal: AbortSignal,
  release: () => void, clear: () => void): void {
  const options = { capture: true, passive: true, signal }
  window.addEventListener('blur', clear, { signal })
  document.addEventListener('visibilitychange', clear, { signal })
  if ('pointerId' in start) {
    const finish = (end: PointerEvent) => {
      if (end.pointerId !== start.pointerId) return
      if (end.type === 'pointerup') release()
      else clear()
    }
    window.addEventListener('pointerup', finish, options)
    window.addEventListener('pointercancel', finish, options)
    node.addEventListener('pointerleave', finish, { signal })
  } else {
    node.addEventListener('focusout', clear, { signal })
    window.addEventListener('keyup', event => { if (event.key === start.key) release() }, options)
  }
}

// 快速触击的 down/up 可能在同一帧内完成。只为装饰保留短按反馈，
// 原生 click 的值和焦点不等待定时器。下一次按下沿当前变换继续。
function bindPulse(root: HTMLElement, signal: AbortSignal): void {
  let target: HTMLElement | null = null
  let timer: number | undefined
  let contact: AbortController | undefined
  const settings = watchSettings(clear)
  function clear() {
    settings.stop()
    contact?.abort()
    contact = undefined
    window.clearTimeout(timer)
    timer = undefined
    target?.removeAttribute('data-vq-pulse')
    target = null
  }
  function pulse(event: PointerEvent | KeyboardEvent) {
    if (!allowLight(true) || !(event.target instanceof Element)) return
    if (event.target.closest(':disabled,[aria-disabled=true],[aria-busy=true]')) return
    const node = event.target.closest<HTMLElement>(
      compact + ',.vq-btn, .vq-chip, .vq-checks label, .vq-step button, .vq-pages a[href], .vq-format button, ' +
      '.vq-data-list label, .vq-data-action, .vq-password button, .vq-order button, .vq-table button',
    )
    if (!node || !root.contains(node)) return
    clear()
    target = node
    node.setAttribute('data-vq-pulse', '')
    settings.start()
    if ('pointerId' in event || event.key === ' ') {
      contact = new AbortController()
      trackPress(node, event, contact.signal, () => {
        contact?.abort()
        contact = undefined
        if (timer === undefined) clear()
      }, clear)
    }
    timer = window.setTimeout(() => {
      timer = undefined
      if (!contact) clear()
    }, motion.press.ms)
  }
  root.addEventListener('pointerdown', event => {
    if (event.isPrimary && !event.button) pulse(event)
  }, { signal, passive: true })
  root.addEventListener('keydown', event => {
    if (event.isComposing || event.repeat || event.defaultPrevented) return
    if (event.key === 'Enter' || event.key === ' ') pulse(event)
  }, { signal })
  signal.addEventListener('abort', clear, { once: true })
}

export { stepperMarkup } from './basic/stepper.js'
