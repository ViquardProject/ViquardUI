import { bindSelect } from '../../packages/components/data.js'
import { icon } from './icons.js'

export function choiceField(key: string, name: string, options: string) {
  const id = 'vq-' + key
  return `<div class="vq-data-field"><label id="${id}-label" for="${id}">${name}</label>
    <div class="vq-choice-host">
      <select id="${id}" class="vq-field">${options}</select>
      <button id="${id}-trigger" type="button" class="vq-field" data-vq-elastic="field" hidden aria-haspopup="menu"
        aria-expanded="false" aria-controls="${id}s" aria-labelledby="${id}-label ${id}-text">
        <span id="${id}-text"></span><i aria-hidden="true">
          ${icon('chevron-up', 16)}${icon('chevron-down', 16)}</i>
      </button>
    </div>
  </div>
  <div id="${id}s" role="menu" aria-label="${name}" hidden></div>`
}

export function mountField(root: HTMLElement, signal: AbortSignal) {
  const select = root.querySelector('select')!
  const button = root.querySelector<HTMLButtonElement>('.vq-choice-host button')!
  const menu = root.querySelector<HTMLElement>('[role=menu]')!
  bindSelect(select, button, menu, signal)
  return select
}
