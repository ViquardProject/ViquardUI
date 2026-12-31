import { wheel } from './wheel.js'
import { lightBand } from './motion.js'
import { morphLabel } from './ink.js'
import { word, type Copy } from '../shared/copy.js'
import { commit, convertible, esc, icon, output, two, type FieldOptions } from './model.js'

function drum(label: string,max: number) {
  return `<div role="spinbutton" class="vf-drum" tabindex="0" aria-label="${label}" aria-valuemin="0"
    aria-valuemax="${max}" aria-valuenow="0"><div aria-hidden="true">
    ${'<span></span>'.repeat(5)}</div></div>`
}
export function measureMarkup(o: FieldOptions,copy:Copy) {
  const label=(key:string)=>esc(word(copy,key,{label:o.label},'{label}'))
  if(o.kind==='time') return `<div class="vf-wheel" dir="ltr">
    <i aria-hidden="true"></i>
    ${drum(label('hours'),23)}<b aria-hidden="true">:</b>${drum(label('minutes'),60-(o.step ?? 1))}
    </div><output></output>`
  if(o.kind==='unit') return `<div class="vf-unit">
    <input type="number" step="any" value="${o.amount}" aria-label="${esc(o.label)}" inputmode="decimal"
      ${o.min === undefined ? '' : `min="${o.min}"`} ${o.max === undefined ? '' : `max="${o.max}"`}>
    <div class="vq-select-field">
      <select aria-label="${label('unit')}">${o.units.map((u,i)=>`<option value="${i}">${esc(u.label)}</option>`).join('')}</select>
      ${icon('m6 9 6 6 6-6',16)}</div></div><output></output>`
  return undefined
}

export function time(root: HTMLElement,signal:AbortSignal,initial:string,step:number) {
  const current=initial.split(':').map(Number)
  const field=root.querySelector<HTMLInputElement>('[data-vf-value]')!
  const band=lightBand(root.querySelector<HTMLElement>('.vf-wheel')!,signal)
  function save(notify=true) {
    const value=current.map(two).join(':')
    output(root,word(root,'value',{value}))
    commit(root,value,notify)
  }
  root.querySelectorAll<HTMLElement>('.vf-drum').forEach((el,index)=>{
    const inc=index===0?1:step
    const total=index===0?24:60/step
    function update(n:number) {
      current[index]=n
      el.setAttribute('aria-valuenow',String(n))
      el.setAttribute('aria-valuetext',word(root,index?'minute':'hour',{value:two(n)},'{value}'))
    }
    update(current[index]!)
    wheel(el,signal,index,band,total,inc,current[index]!,field,n=>{update(n);save()})
  })
  save(false)
}

// Rounding to fewer significant figures can exceed Number.MAX_VALUE.
function short(value: number, precision: number) {
  const rounded=Number(value.toPrecision(precision))
  return Number.isFinite(rounded) ? rounded : value
}

export function unit(root:HTMLElement,signal:AbortSignal,{units,min,max}:Extract<FieldOptions,{kind:'unit'}>) {
  const input=root.querySelector('input')!
  const select=root.querySelector('select')!
  const convert=morphLabel(root.querySelector('output')!,signal)
  const selected=()=>units[select.selectedIndex] ?? units[0]!
  const first=units[0]!.factor
  const inUnit=(n:number)=>first===selected().factor ? n : n*first/selected().factor
  function bounds() {
    if (min!==undefined) input.min=String(inUnit(min))
    if (max!==undefined) input.max=String(inUnit(max))
  }
  let absolute=input.valueAsNumber*selected().factor
  function show(notify=true) {
    const bad=!Number.isFinite(input.valueAsNumber) ? 'invalid'
      : !convertible(absolute,units,input.valueAsNumber) ? 'overflow'
      : input.validity.rangeUnderflow ? 'minimum' : input.validity.rangeOverflow ? 'maximum' : ''
    input.setAttribute('aria-invalid',String(!!bad))
    if (bad) {
      const value=bad==='minimum' ? input.min : input.max
      const message=word(root,bad,{value,unit:selected().label},word(root,'invalid'))
      input.setCustomValidity(message || input.getAttribute('aria-label') || '—')
      convert(message)
    } else {
      input.setCustomValidity('')
      const samples=units.filter(u=>u!==selected()).map(u=>word(root,'sample',
        {value:short(absolute/u.factor,5),unit:u.label},'{value} {unit}'))
      convert(samples.join(word(root,'separator',{},' ')))
    }
    commit(root,bad?'':String(absolute),notify)
  }
  input.addEventListener('input',()=>{
    absolute=input.valueAsNumber*selected().factor
    show()
  },{signal})
  select.addEventListener('change',()=>{
    bounds()
    if(convertible(absolute,units,input.valueAsNumber)) {
      const exact=absolute/selected().factor
      const rounded=short(exact,10)
      const exceeds=(n:number)=>n<Number(input.min || -Infinity)||n>Number(input.max || Infinity)
      input.value=String(exceeds(exact)||exceeds(rounded) ? exact : rounded)
    } else absolute=input.valueAsNumber*selected().factor
    show()
  },{signal})
  input.addEventListener('invalid',event=>{ event.preventDefault(); input.focus() },{signal})
  signal.addEventListener('abort',()=>input.setCustomValidity(''),{once:true})
  bounds()
  show(false)
}
