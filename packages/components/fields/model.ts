import { escape } from '../../core/markup.js'

export interface Member { name: string; role: string }
export interface Unit { label: string; factor: number }
export interface VisitDay { day: string; times: readonly string[]; unavailable?: readonly string[] }
export type Regions = Readonly<Record<string, Readonly<Record<string, readonly string[]>>>>
export type FieldOptions = {
  /** Accessible name and optional native form key. */
  label: string
  name?: string
} & (
  | { kind: 'code'; length?: 4 | 5 | 6 }
  | { kind: 'tags'; tags?: readonly string[]; limit?: number }
  | { kind: 'rating'; rating?: number }
  | { kind: 'color'; colors: readonly string[]; value?: string }
  | { kind: 'time'; time?: string; step?: 1 | 5 | 10 | 15 | 30 }
  | { kind: 'filters' | 'transfer'; items: readonly string[]; selected?: readonly string[] }
  /** Initial amount and optional inclusive bounds are expressed in the first unit. */
  | { kind: 'unit'; units: readonly Unit[]; amount: number; min?: number; max?: number }
  | { kind: 'slots'; days: readonly VisitDay[] }
  | { kind: 'members'; members: readonly Member[] }
  | { kind: 'address'; regions: Regions }
  | { kind: 'password' }
)

export const isColor = (s: string) => /^#[\da-f]{6}$/i.test(s)
export function validate(o: FieldOptions) {
  const requireList = (items: readonly string[]) => {
    if (!items.length || items.some(s=>!s.trim()) || new Set(items).size !== items.length) {
      throw new RangeError('Supply non-empty, distinct choices')
    }
  }
  if (!o.label.trim()) throw new RangeError('Provide a field label')
  switch (o.kind) {
    case 'code': if (![4,5,6].includes(o.length ?? 6)) throw new RangeError('Invalid code length'); break
    case 'tags': {
      const n=o.limit ?? 8
      if (!Number.isInteger(n) || n<1 || (o.tags?.length ?? 0)>n) throw new RangeError('Invalid tag limit')
      if (o.tags?.length) requireList(o.tags.map(s => s.trim().normalize()))
      break
    }
    case 'rating':
      if (![0,1,2,3,4,5].includes(o.rating ?? 0)) throw new RangeError('Choose a score from 0 to 5')
      break
    case 'color':
      requireList(o.colors.map(c=>c.toLowerCase()))
      if (!o.colors.every(isColor) || (o.value !== undefined && !isColor(o.value))) throw new RangeError('Use #RRGGBB')
      break
    case 'time':
      if (![1,5,10,15,30].includes(o.step ?? 1)) throw new RangeError('Invalid minute step')
      if (o.time !== undefined && (!/^([01]\d|2[0-3]):[0-5]\d$/.test(o.time) ||
          +o.time.slice(-2) % (o.step ?? 1))) throw new RangeError('Time must align with the minute step')
      break
    case 'filters': case 'transfer':
      requireList(o.items)
      if (o.selected?.some(s=>!o.items.includes(s))) throw new RangeError('Unknown item')
      break
    case 'unit':
      requireList(o.units.map(u=>u.label))
      checkUnits(o)
      break
    case 'slots':
      requireList(o.days.map(d=>d.day))
      for(const d of o.days) {
        requireList(d.times)
        if (d.unavailable?.some(t=>!d.times.includes(t))) throw new RangeError('Unknown time slot')
      }
      break
    case 'members': requireList(o.members.map(m=>m.name)); break
    case 'address':
      requireList(Object.keys(o.regions))
      for(const cities of Object.values(o.regions)) {
        requireList(Object.keys(cities))
        for(const areas of Object.values(cities)) requireList(areas)
      }
      break
  }
}

function checkUnits(o: Extract<FieldOptions,{kind:'unit'}>) {
  if (!o.units.every(u=>Number.isFinite(u.factor) && u.factor>0)) {
    throw new RangeError('Use a finite amount and positive conversion factors')
  }
  for (const n of [o.amount, o.min, o.max]) {
    if (n === undefined) continue
    if (!Number.isFinite(n) || !convertible(n * o.units[0]!.factor, o.units, n)) {
      throw new RangeError('Value cannot be expressed in all units')
    }
  }
  if (!(o.amount >= (o.min ?? -Infinity) && o.amount <= (o.max ?? Infinity))) {
    throw new RangeError('Initial amount must be within bounds')
  }
}

export function convertible(base: number, units: readonly Unit[], amount: number) {
  return units.every(({factor}) => {
    const result = base / factor
    return Number.isFinite(result) && (result !== 0 || amount === 0)
  })
}

export const esc = escape
export const panel = 'class="vq-crystal" data-glass="control"'
export const two = (n: number) => String(n).padStart(2,'0')
export function icon(path: string, size = 18) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" stroke="currentColor" fill="none" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
}
export function radio(index: number, text: string, content?: string, disabled=false) {
  return `<button type="button" role="radio" aria-label="${esc(text)}" aria-checked="false" tabindex="-1"
    data-vf-at="${index}" ${disabled?'disabled':''}>${content ?? esc(text)}</button>`
}
export function selectRadio(root: HTMLElement, index: number) {
  const all=root.querySelectorAll<HTMLButtonElement>('[role=radio]')
  const first=index<0 ? Array.from(all).findIndex(n=>!n.disabled) : index
  all.forEach((node,i)=>{
    node.setAttribute('aria-checked',String(i===index))
    node.tabIndex=i===first ? 0 : -1
  })
}
export function output(root: HTMLElement, text: string) {
  const out=root.querySelector('output')
  if(out && out.value!==text) out.value=text
}
export function commit(root: HTMLElement, value: string, notify=true) {
  const input=root.querySelector<HTMLInputElement>('[data-vf-value]')!
  if(input.value===value) return
  input.value=value
  if(!notify) return
  input.dispatchEvent(new Event('input',{bubbles:true}))
  input.dispatchEvent(new Event('change',{bubbles:true}))
}
export function clicks(root: HTMLElement, signal: AbortSignal, action: (b: HTMLButtonElement)=>void) {
  root.addEventListener('click',e=>{
    const button=e.target instanceof Element ? e.target.closest('button') : null
    if(button && root.contains(button) && !button.disabled) action(button)
  },{signal})
}
export function navigate(e: KeyboardEvent) {
  if (!(e.target instanceof HTMLButtonElement) || e.target.getAttribute('role')!=='radio' || e.altKey || e.metaKey || e.ctrlKey) return
  const group=e.target.closest<HTMLElement>('[role=radiogroup]')!
  const buttons=Array.from(group.querySelectorAll<HTMLButtonElement>('button:not(:disabled)'))
  const move=getComputedStyle(group).direction==='rtl' ? -1 : 1
  const index=buttons.indexOf(e.target)
  const choices:Record<string,number>={ArrowRight:index+move,ArrowLeft:index-move,ArrowDown:index+1,
    ArrowUp:index-1,Home:0,End:buttons.length-1}
  if(!Object.hasOwn(choices,e.key)) return
  e.preventDefault()
  const target=buttons[(buttons.length+choices[e.key]!)%buttons.length]!
  target.focus()
  target.click()
}
