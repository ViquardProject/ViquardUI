import { swatchMarkup } from '../../packages/components/nav.js'

export const tints = [
  ['blue','蓝色'], ['green','绿色'], ['orange','橙色'], ['rose','玫红色'], ['violet','紫色'],
] as const

const colors = [['system','系统配色'], ...tints] as const

export function palette(name: string) {
  return `<div id="${name}" class="lab-palette" role="radiogroup" aria-label="组件强调色">
    ${colors.map(([value,label]) => swatchMarkup({ name, value, label, checked: value === 'system' })).join('')}
  </div>`
}

export function accents(signal: AbortSignal, initial='system') {
  const root = document.documentElement
  const controls = document.querySelectorAll<HTMLInputElement>('.lab-palette input')
  function select(value: string | null) {
    const selected = colors.find(([id]) => id === value)?.[0] ?? 'system'
    if (selected === 'system') delete root.dataset.accent
    else root.dataset.accent = selected
    controls.forEach(input => { input.checked = input.value === selected })
  }
  controls.forEach(input => input.addEventListener('change', () => select(input.value), { signal }))
  document.getElementById('lab-system')!.addEventListener('click', () => select(null), { signal })
  select(new URLSearchParams(location.search).get('accent') ?? initial)
}
