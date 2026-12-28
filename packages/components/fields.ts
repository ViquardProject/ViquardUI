import { copyAttr, type Copy } from './shared/copy.js'
import { esc, navigate, validate, type FieldOptions } from './fields/model.js'
import { basicMarkup, code, password, rating, tags, color } from './fields/entry.js'
import { measureMarkup, time, unit } from './fields/measure.js'
import { choicesMarkup, filters, transfer, members, slots, address } from './fields/choices.js'

export type { FieldOptions, Unit, Member, VisitDay, Regions } from './fields/model.js'

/** Stateless, SSR-safe markup. Only initial configuration is serialized. */
export function fieldMarkup(options: FieldOptions, copy:Copy={}) {
  validate(options)
  const {kind,name,label}=options
  const formKey=name ? `name="${esc(name)}"` : ''
  const direct=kind==='code'||kind==='password'
  const initial=direct ? {kind,name,label,...(kind==='code'?{length:options.length}:{})} : options
  const content=basicMarkup(options,formKey,copy) ?? measureMarkup(options,copy) ?? choicesMarkup(options,copy)
  if(content===undefined) throw new RangeError('Unknown field kind')
  return `<div class="vq-vf vq-crystal" data-glass="panel" role="group" aria-label="${esc(label)}"
    ${copyAttr(copy)} data-vq-field="${kind}" data-vf-source="${esc(JSON.stringify(initial))}">
    ${content}${direct ? '' : `<input hidden type="hidden" data-vf-value ${formKey}>`}
  </div>`
}

function attach(root: HTMLElement, signal: AbortSignal, o: FieldOptions) {
  root.addEventListener('keydown',navigate,{signal})
  switch (o.kind) {
    case 'code': return code(root,signal,o.length ?? 6)
    case 'tags': return tags(root,signal,o.tags ?? [],o.limit ?? 8)
    case 'rating': return rating(root,signal,o.rating ?? 0)
    case 'color': return color(root,signal,o.value ?? o.colors[0]!,o.colors)
    case 'time': return time(root,signal,o.time ?? '00:00',o.step ?? 1)
    case 'filters': return filters(root,signal,o.items,o.selected ?? [])
    case 'unit': return unit(root,signal,o.units)
    case 'transfer': return transfer(root,signal,o.items,o.selected ?? [])
    case 'slots': return slots(root,signal,o.days)
    case 'members': return members(root,signal,o.members)
    case 'address': return address(root,signal,o.regions)
    case 'password': return password(root,signal)
  }
}

const sessions=new WeakMap<HTMLElement, () => void>()
function mount(root: HTMLElement, signal: AbortSignal) {
  if(sessions.has(root)) return
  const source=JSON.parse(root.dataset.vfSource!) as FieldOptions
  let current=new AbortController()
  attach(root,current.signal,source)
  const form=root.closest('form')
  function reset(event: Event) {
    function restore(){
      if(signal.aborted || event.defaultPrevented || form!==root.closest('form')) return
      current.abort()
      current=new AbortController()
      attach(root,current.signal,source)
    }
    // For native reset buttons the first checkpoint can precede the default action.
    queueMicrotask(()=>event.eventPhase===Event.NONE ? restore() : setTimeout(restore,0))
  }
  const stop=()=>{
    current.abort()
    sessions.delete(root)
    form?.removeEventListener('reset',reset)
  }
  form?.addEventListener('reset',reset)
  sessions.set(root,stop)
  signal.addEventListener('abort',stop,{once:true})
}

/** Attach once per field. Aborting the signal also detaches form reset hooks. */
export function bindFields(root: HTMLElement, signal: AbortSignal) {
  if(signal.aborted) return
  const selector='.vq-vf[data-vq-field]'
  if(root.matches(selector)) mount(root,signal)
  for(const item of root.querySelectorAll<HTMLElement>(selector)) mount(item,signal)
}
