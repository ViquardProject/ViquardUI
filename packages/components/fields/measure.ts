import { wheel } from './wheel.js'
import { lightBand } from './motion.js'
import { morphLabel } from './ink.js'
import { word, type Copy } from '../shared/copy.js'
import { commit, esc, icon, output, two, type FieldOptions, type Unit } from './model.js'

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
    <input type="number" step="any" value="${o.amount}" aria-label="${esc(o.label)}" inputmode="decimal">
    <div class="vq-select-field">
      <select aria-label="${label('unit')}">${o.units.map((u,i)=>`<option value="${i}">${esc(u.label)}</option>`).join('')}</select>
      ${icon('m6 9 6 6 6-6',16)}</div></div><output></output>`
  return undefined
}

export function time(root: HTMLElement,signal:AbortSignal,initial:string,step:number) {
  const current=initial.split(':').map(Number)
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
    wheel(el,signal,index,band,total,inc,current[index]!,n=>{update(n);save()})
  })
  save(false)
}

export function unit(root:HTMLElement,signal:AbortSignal,units:readonly Unit[]) {
  const input=root.querySelector('input')!
  const select=root.querySelector('select')!
  const convert=morphLabel(root.querySelector('output')!,signal)
  const selected=()=>units[select.selectedIndex]!
  const round=(n:number)=>Number(n.toPrecision(10))
  let absolute=input.valueAsNumber*selected().factor
  function show(notify=true) {
    const valid=Number.isFinite(absolute)
    const samples=units.filter(u=>u!==selected()).map(u=>word(root,'sample',
      {value:Number((absolute/u.factor).toPrecision(5)),unit:u.label},'{value} {unit}'))
    convert(valid ? samples.join(word(root,'separator',{},' ')) : word(root,'invalid'))
    commit(root,valid?String(absolute):'',notify)
  }
  input.addEventListener('input',()=>{
    absolute=input.valueAsNumber*selected().factor
    show()
  },{signal})
  select.addEventListener('change',()=>{
    if(Number.isFinite(absolute)) input.value=String(round(absolute/selected().factor))
    show()
  },{signal})
  show(false)
}
