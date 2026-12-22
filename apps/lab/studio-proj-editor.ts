import { bindAdjust } from '../../packages/components/adjust.js'
import { bindColor, contentMotion, onAccent } from '../../packages/components/nav.js'
import { part } from './nav-parts.js'
import { artwork } from './studio-parts.js'
import { encode, validate, type Project, type Theme } from './studio-proj-model.js'

/** Only local text enters the mirror. Avoid building a token tree for pathological input. */
function highlight(view: HTMLElement, text: string) {
  const pattern = /"(?:[^"\\\n]|\\.)*"(?=\s*:)|"(?:[^"\\\n]|\\.)*"|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?/g
  const tokens = document.createDocumentFragment()
  let last = 0, count = 0
  for (const match of text.matchAll(pattern)) {
    if (++count > 128) break
    const token = match[0]
    const offset = match.index
    if (last !== offset) tokens.append(text.slice(last,offset))
    last = offset + token.length
    const span = document.createElement('span')
    span.className = token.startsWith('"') ? /^\s*:/.test(text.slice(last)) ? 'pjt-key' : 'pjt-string' : 'pjt-scalar'
    span.textContent = token
    tokens.append(span)
  }
  tokens.append(text.slice(last) + '\n')
  view.replaceChildren(tokens)
}

function mirror(root: HTMLElement, signal: AbortSignal, field: HTMLTextAreaElement) {
  const code = part(root,'.pjt-code')
  const gutter = part(root,'.pjt-lines')
  const location = part(root,'.pjt-coordinates')
  const scroll = () => {
    code.style.transform = 'translate(' + -field.scrollLeft + 'px,' + -field.scrollTop + 'px)'
    gutter.style.transform = 'translateY(' + -field.scrollTop + 'px)'
  }
  const position = () => {
    const offset = field.selectionDirection === 'backward' ? field.selectionStart : field.selectionEnd
    const start = field.value.slice(0,offset)
    const row = start.split('\n').length
    const column = [...start.slice(start.lastIndexOf('\n') + 1)].length + 1
    location.textContent = `行 ${row}　列 ${column}`
  }
  field.addEventListener('scroll',scroll,{signal,passive:true})
  document.addEventListener('selectionchange', () => { if (document.activeElement === field) position() }, {signal})
  for (const event of ['select','click','keyup']) field.addEventListener(event,position,{signal})
  return () => {
    const lines = field.value.split('\n').length
    gutter.textContent = Array.from({length: lines},(_,i) => i+1).join('\n')
    highlight(code,field.value)
    scroll()
    position()
  }
}

function preview(root: HTMLElement, signal: AbortSignal, update: (patch: Partial<Theme>) => void) {
  const sample = part(root,'.pjt-sample')
  const color = part<HTMLInputElement>(sample,'[type=color]')
  const slider = part<HTMLInputElement>(sample,'[type=range]')
  const toggle = part<HTMLInputElement>(sample,'[type=checkbox]')
  const image = part<HTMLImageElement>(sample,'img')
  bindAdjust(sample,signal)
  bindColor(color,'pjt-palette',signal)
  color.addEventListener('change', () => update({accent:color.value.toUpperCase()}), {signal})
  slider.addEventListener('change', () => update({intensity:slider.valueAsNumber}), {signal})
  toggle.addEventListener('change', () => update({notifications:toggle.checked}), {signal})
  return (theme: Theme, valid: boolean) => {
    sample.inert = !valid
    part(root,'.pjt-stale').hidden = valid
    if (image.dataset.cover !== theme.cover) {
      image.dataset.cover = theme.cover
      image.src = artwork(theme.cover)
    }
    part(sample,'h2').textContent = theme.name
    sample.style.setProperty('--vq-accent',theme.accent)
    sample.style.setProperty('--vq-on-accent',onAccent(theme.accent))
    sample.style.borderRadius = theme.radius + 'px'
    part(sample,'.pjt-color span').textContent = theme.accent
    if (color.value !== theme.accent.toLowerCase()) {
      color.value = theme.accent
      color.dispatchEvent(new Event('vq-sync'))
    }
    if (slider.valueAsNumber !== theme.intensity) {
      slider.valueAsNumber = theme.intensity
      slider.dispatchEvent(new Event('vq-sync'))
    }
    if (toggle.checked !== theme.notifications) {
      toggle.checked = theme.notifications
      toggle.dispatchEvent(new Event('change'))
    }
  }
}

export function editor(root: HTMLElement, model: Project, signal: AbortSignal, mark: () => void) {
  const { files, status } = model
  const current = () => files[status.current]!
  const field = part<HTMLTextAreaElement>(root,'.pjt-input textarea')
  const notice = part(root,'#pjt-message')
  const paint = mirror(root,signal,field)
  const animate = contentMotion(signal)
  let shown = status.current
  function refresh() {
    const file = current()
    const result = validate(file.draft)
    if (result.value) file.theme = result.value
    field.setAttribute('aria-invalid',String(!!result.issue))
    notice.textContent = result.issue ?? ''
    notice.hidden = !result.issue
    part(root,'[data-tool=toggleConsole] span').textContent = result.issue ? '1 个问题' : 'JSON'
    sample(file.theme, !result.issue)
    paint()
  }
  const sample = preview(root,signal,patch => {
    if (!notice.hidden || signal.aborted) return
    const next = { ...current().theme, ...patch }
    if (encode(current().theme) === encode(next)) return
    current().draft = encode(next)
    field.value = current().draft
    model.keep(status.current)
    refresh()
    mark()
  })
  field.addEventListener('input', () => {
    current().draft = field.value
    model.keep(status.current)
    refresh()
    mark()
  }, {signal})
  const load = () => {
    files[shown]!.cursor = field.selectionStart
    const delta = status.current - shown
    shown = status.current
    field.value = current().draft
    field.setSelectionRange(current().cursor,current().cursor)
    field.scrollLeft = field.scrollTop = 0
    refresh()
    if (delta) animate(part(root,'.pjt-sample'),delta,6)
  }
  return { field,load }
}
