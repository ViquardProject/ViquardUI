type Source = HTMLSelectElement | HTMLInputElement

/** A single accessible trigger replaces the system picker. Keep the native form value and fallback. */
export function attach(field: Source, id: string, signal: AbortSignal, kind: 'color' | 'select') {
  const label = field.getAttribute('aria-label') || field.name
  const button = document.createElement('button')
  const panel = document.createElement('div')
  const choices = kind === 'select'
  button.className = 'vq-' + kind
  button.type = 'button'
  button.setAttribute('aria-haspopup',choices ? 'menu' : 'dialog')
  button.setAttribute('aria-controls',id)
  button.setAttribute('aria-expanded','false')
  panel.id = id
  panel.hidden = true
  panel.className = choices ? 'vq-choices' : 'vq-float vq-callout vq-palette'
  panel.setAttribute('role',choices ? 'menu' : 'dialog')
  panel.setAttribute('aria-label',label)
  field.classList.add('vq-form-value')
  field.after(button,panel)
  signal.addEventListener('abort', () => {
    field.classList.remove('vq-form-value')
    button.remove()
    panel.remove()
  }, { once:true })
  return { label,button,panel }
}
