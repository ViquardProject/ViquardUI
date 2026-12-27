import { contentMotion } from '../../packages/components/nav.js'
import type { Snapshot } from './bridge.js'

export function editTitle(frame: Snapshot, signal: AbortSignal) {
  const edit = document.getElementById('lab-edit')!
  const form = document.querySelector<HTMLFormElement>('#lab-copy')!
  const tools = document.querySelector<HTMLElement>('.lab-tools')!
  const field = form.querySelector('input')!
  const enter = contentMotion(signal)
  let original = ''
  function finish(cancel: boolean) {
    if (cancel || !field.value.trim()) frame.title.textContent = original
    form.hidden = true
    tools.hidden = false
    // Keep the next hit target stationary as keyboard focus returns.
    enter(tools, -1, 0)
    edit.focus({ preventScroll: true })
  }
  edit.addEventListener('click', () => {
    if (frame.image.parentElement!.hasAttribute('data-grid')) document.getElementById('lab-change')!.click()
    original = frame.title.textContent || 'Liquid Glass'
    field.value = original
    tools.hidden = true
    form.hidden = false
    enter(form, 1, 7)
    field.focus()
    field.select()
  }, { signal })
  field.addEventListener('input', () => { frame.title.textContent = field.value }, { signal })
  field.addEventListener('keydown', e => {
    if (e.key === 'Escape' && !e.isComposing) finish(true)
  }, { signal })
  form.querySelector('button')!.addEventListener('click', () => finish(true), { signal })
  form.addEventListener('submit', e => { e.preventDefault(); finish(false) }, { signal })
}

export function fit(frame: Snapshot) {
  const { host, title, width } = frame
  const sibling = host.querySelector<HTMLElement>('.lab-type')!
  sibling.textContent = title.textContent
  const range = document.createRange()
  range.selectNodeContents(title)
  const naturalWidth = range.getBoundingClientRect().width
  const style = getComputedStyle(title)
  const font = parseFloat(style.fontSize)
  const height = parseFloat(style.lineHeight)
  const fitSize = Math.min(height * .66, font * width * (width < 510 ? .84 : .695) / Math.max(1, naturalWidth))
  const size = Math.floor(fitSize * 10) / 10 + 'px'
  title.style.fontSize = sibling.style.fontSize = size
  const reflection = host.querySelector<HTMLElement>('.lab-return .lab-type')!
  reflection.style.fontSize = size
  reflection.style.width = width + 'px'
  reflection.textContent = title.textContent
  frame.revision++
}

// Cache the glyph run once per title/layout revision. Measure from the visible
// DOM rather than assuming an English string, system font or fixed width.
export function paintType(frame: Snapshot, width: number, height: number) {
  const { title, image } = frame
  const text = title.textContent ?? ''
  if (!text || image.parentElement!.hasAttribute('data-grid')) return () => undefined
  const style = getComputedStyle(title)
  const range = document.createRange()
  range.selectNodeContents(title)
  const box = range.getBoundingClientRect()
  const base = image.getBoundingClientRect()
  const x = box.left - base.left
  const y = box.top - base.top + box.height / 2
  const font = style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily
  const scaleX = width / frame.width, scaleY = height / frame.height
  const spacing = style.letterSpacing
  return (ctx: CanvasRenderingContext2D, top: number) => {
    ctx.save()
    ctx.setTransform(scaleX, 0, 0, scaleY, x * scaleX, y * scaleY - top)
    ctx.font = font
    if ('letterSpacing' in ctx) ctx.letterSpacing = spacing
    ctx.textBaseline = 'alphabetic'
    ctx.textAlign = 'left'
    ctx.fillStyle = '#fff'
    const metrics = ctx.measureText(text)
    const actual = metrics.width
    // DOM line boxes centre the font box, not the ink or the em square.
    const baseline = (metrics.fontBoundingBoxAscent - metrics.fontBoundingBoxDescent)/2
    if (actual > 0) ctx.scale(box.width / actual, 1)
    if (!Number.isFinite(baseline)) ctx.textBaseline = 'middle'
    ctx.fillText(text, 0, baseline || 0)
    ctx.restore()
  }
}
