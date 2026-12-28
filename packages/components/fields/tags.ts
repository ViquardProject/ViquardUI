import { word, type Copy } from '../shared/copy.js'
import { clicks, commit, esc, icon, output } from './model.js'
import { reflow } from './reflow.js'

const plus = icon('M5 12H19 M12 5V19')
const cross = icon('M6 6 18 18 M18 6 6 18', 15)
const check = icon('M4 12 9 17 20 6')
const split = /[,，、;；\r\n\t]+/
const key = (s: string) => s.trim().normalize()

export function tagMarkup(label: string, copy: Copy) {
  return `<div class="vf-tags"><div></div><div class="vf-tag-slot"><div class="vf-tag-editor">
    <input type="text" aria-label="${esc(label)}" autocomplete="off" placeholder="${esc(word(copy,'add'))}">
    <button type="button" data-save-tag aria-label="${esc(word(copy,'add',{ label },'{label}'))}">${plus}</button>
    <button type="button" data-cancel-tag hidden aria-label="${esc(word(copy,'cancel',{},'×'))}">${cross}</button>
  </div></div></div><output></output>`
}

function tag(root: HTMLElement, name: string, index: number, editing: number) {
  const edit = esc(word(root,'edit',{name},'{name}'))
  const remove = esc(word(root,'remove',{name},'− {name}'))
  return `<span class="vf-tag">
    <button type="button" data-edit-tag="${index}" aria-label="${edit}" data-vq-tip="${edit}"
      aria-pressed="${editing === index}"><span dir="auto">${esc(name)}</span></button>
    <button type="button" data-remove-tag="${index}"><span>${remove}</span>${cross}</button>
  </span>`
}

// The browser strips line breaks when pasting into a single-line input. Split
// the original text first, taking account of the currently selected text.
function bindInput(input: HTMLInputElement, signal: AbortSignal, insert: () => void,
  cancel: () => boolean, erase: () => void, previous: () => void,
  editing: () => boolean, multiline: () => void) {
  input.addEventListener('paste', event => {
    const text = event.clipboardData?.getData('text/plain')
    if (!text || !split.test(text) || input.readOnly || input.disabled) return
    // While renaming a single tag, punctuation belongs to its name.
    if (editing()) {
      if (/[\r\n\t]/.test(text)) { event.preventDefault(); multiline() }
      return
    }
    event.preventDefault()
    const a = input.selectionStart ?? input.value.length, b = input.selectionEnd ?? a
    input.value = input.value.slice(0,a) + text.split(split).join(',') + input.value.slice(b)
    insert()
  }, {signal})
  input.addEventListener('keydown', event => {
    if (event.isComposing || event.keyCode === 229 || event.ctrlKey || event.altKey || event.metaKey || input.readOnly) return
    if (event.key === 'Enter' || (!editing() && split.test(event.key))) {
      event.preventDefault()
      insert()
    } else if (event.key === 'Escape' && cancel()) {
      event.preventDefault()
      event.stopPropagation()
    } else if (!input.value && !event.repeat) {
      if (event.key === 'Backspace') erase()
      if (event.key === 'ArrowLeft') previous()
    }
  }, {signal})
}

function append(list: string[], input: HTMLInputElement, limit: number) {
  const known = new Set(list.map(key)), pending: string[] = []
  let duplicate = false, long = false
  for (const text of input.value.split(split)) {
    const value = text.trim()
    if (!value) continue
    if (known.has(key(value))) { duplicate = true; continue }
    known.add(key(value))
    if (Array.from(value).length > 36) { pending.push(value); long = true }
    else if (list.length < limit) list.push(value)
    else pending.push(value)
  }
  input.value = pending.join(', ')
  return long ? 'long' : pending.length ? 'full' : duplicate ? 'duplicate' : ''
}

function nameError(list: string[], editing: number, name: string) {
  if (!name) return 'single'
  if (Array.from(name).length > 36) return 'long'
  return list.some((s,i) => i !== editing && key(s) === key(name)) ? 'exists' : ''
}

function tagView(root: HTMLElement, signal: AbortSignal, list: string[], limit: number) {
  const input = root.querySelector('input')!, arrange = reflow(root,signal)
  const items = root.querySelector<HTMLElement>('.vf-tags > div')!
  const save = root.querySelector<HTMLButtonElement>('[data-save-tag]')!
  const cancel = root.querySelector<HTMLButtonElement>('[data-cancel-tag]')!
  const label = root.getAttribute('aria-label') || ''
  let message = ''
  function report(editing: number, msg: string) {
    message = msg
    input.setAttribute('aria-invalid', String(msg === 'long' || editing >= 0 && !!msg))
    output(root,word(root,msg || (editing >= 0 ? 'editing' : 'count'),{count:list.length,limit,name:list[editing] || ''}))
  }
  // Recheck a rejected draft without replacing the editor or committing tags.
  function revise(editing: number) {
    if (!message) return
    const msg = editing >= 0 ? nameError(list,editing,input.value.trim()) :
      input.value.split(split).some(name => Array.from(name.trim()).length > 36) ? 'long' : ''
    if (msg !== message) report(editing,msg)
  }
  function show(editing: number, msg: string, notify = true) {
    const active = editing >= 0
    arrange(() => {
      items.innerHTML = list.map((s,i) => tag(root,s,i,editing)).join('')
      cancel.hidden = !active
      save.disabled = !active && list.length >= limit
      save.innerHTML = active ? check : plus
      save.setAttribute('aria-label', active ? word(root,'save',{},'✓') : word(root,'add',{label},'{label}'))
      input.placeholder = word(root,save.disabled ? 'full' : 'add')
      report(editing,msg)
    },notify)
    commit(root,JSON.stringify(list),notify)
  }
  return {input, items, save, cancel, show, revise}
}

export function tags(root: HTMLElement, signal: AbortSignal, initial: readonly string[], limit: number) {
  const list = [...initial]
  const {input, items, save, cancel, show, revise} = tagView(root, signal, list, limit)
  let editing = -1, draft = '', original = ''
  function finish() {
    if (editing < 0) return false
    input.value = draft
    editing = -1
    show(editing,'')
    input.focus()
    return true
  }
  function insert() {
    const name = input.value.trim()
    if (editing < 0) show(editing,append(list,input,limit))
    else if (input.value === original) finish()
    else {
      const error = nameError(list,editing,name)
      if (error) show(editing,error)
      else { list[editing] = name; finish() }
    }
    input.focus()
  }
  input.addEventListener('input',e=>{ if (!(e instanceof InputEvent && e.isComposing)) revise(editing) },{signal})
  input.addEventListener('compositionend',()=>revise(editing),{signal})
  bindInput(input,signal,insert,finish,() => {
    if (editing < 0 && list.length) { list.pop(); show(editing,'') }
  }, () => items.querySelectorAll<HTMLButtonElement>('[data-edit-tag]')[list.length - 1]?.focus(),
  () => editing >= 0, () => show(editing,'single'))
  clicks(root,signal, button => {
    if (input.matches(':disabled') || input.readOnly) return
    if (button === save) return insert()
    if (button === cancel) return finish()
    const index = Number(button.dataset.editTag)
    if (Number.isInteger(index)) {
      if (index === editing) return finish()
      if (editing < 0) draft = input.value
      editing = index
      input.value = list[index]!
      original = input.value
      show(editing,'')
      input.focus()
      input.select()
      return
    }
    const i = Number(button.dataset.removeTag)
    if (!Number.isInteger(i)) return
    const focus = button.matches(':focus-visible')
    list.splice(i,1)
    if (editing === i) finish()
    else {
      if (i < editing) editing--
      show(editing,'')
    }
    const neighbor = items.querySelectorAll<HTMLButtonElement>('[data-remove-tag]')[Math.min(i,list.length-1)]
    if (focus) (neighbor ?? input).focus()
    else input.focus({preventScroll:true})
  })
  show(editing,'',false)
}
