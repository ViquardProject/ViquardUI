import { escape } from '../../core/markup.js'
import { copyAttr, word, type Copy, type Values } from '../shared/copy.js'
import { art } from './art.js'
import { mark, type SurfaceIcon } from './icons.js'
import type { SurfaceItem, SurfaceOptions, InspectorSlider } from './model.js'

export const control = 'class="vq-crystal" data-glass="control"'
export const accent = 'class="vq-crystal" data-glass="accent"'
const panel = 'class="vq-crystal" data-glass="panel"'
const row = 'class="vq-crystal" data-glass="row"'
const dialog = 'data-open aria-haspopup="dialog" aria-expanded="false"'
const button = '<button type="button" '
const details = (note?: string) => note ? `<small dir="auto">${escape(note)}</small>` : ''
const caption = (item:SurfaceItem) => `<span><strong>${escape(item.label)}</strong>${details(item.detail)}</span>`
const output = '<output data-report aria-live="polite"></output>'
const value = (it:SurfaceItem) => `data-value="${escape(it.value ?? it.label)}"`

type Text=(key:string,vars?:Values,fallback?:string)=>string

function close(t:Text) {
  return `${button}data-close aria-label="${t('close')}" data-vq-tip="${t('close')}">${mark('close',16)}</button>`
}
function modal(o:SurfaceOptions,t:Text,body:string) {
  const label=t('title',{},o.description ?? o.label)
  return `<dialog ${panel} aria-label="${label}" ${o.kind==='inspector'?'data-side':''}>
    <div class="vq-sf-bar"><strong>${label}</strong>${close(t)}</div>${body}</dialog>`
}
function tile(o:SurfaceOptions, icon:SurfaceIcon, t:Text) {
  return `${button}${panel} ${dialog} aria-label="${t('open',{label:o.label})}">
    <span class="vq-sf-badge">${mark(icon,22)}</span>${caption({label:o.label,detail:o.description ?? ''})}
    ${mark('right',17)}</button>`
}

function sheet(o:SurfaceOptions, list:readonly SurfaceItem[],t:Text) {
  const rows = list.map(it=>`<li>${mark(it.icon ?? 'pin')}${caption(it)}</li>`).join('')
  return `<div class="vq-sf-postcard">${art(list[0]!)}
    ${button}${panel} ${dialog}>${mark('route')}${caption({label:o.label,detail:o.description ?? ''})}${mark('up',18)}</button></div>
    <dialog ${panel} data-sheet aria-label="${escape(o.label)}">
      ${button}data-drag aria-label="${t('handle')}" aria-expanded="false"><span></span></button>
      <div class="vq-sf-bar"><strong>${escape(o.label)}</strong>${close(t)}</div>
      <ol>${rows}</ol>${button}${accent} data-expand>${t('expand')}</button>
    </dialog>`
}

function actions(o:SurfaceOptions, list:readonly SurfaceItem[],t:Text) {
  return `${tile(o,'folder',t)}${output}
    <dialog ${panel} aria-label="${escape(o.label)}">
      <div class="vq-sf-bar"><strong>${escape(o.label)}</strong></div>
      ${list.map(it=>`${button}${row} data-pick ${value(it)}${it.destructive?' data-danger':''}>
        ${mark(it.icon)}${caption(it)}</button>`).join('')}
      ${button}data-close ${control}>${t('cancel')}</button>
    </dialog>`
}

function commands(o:SurfaceOptions, list:readonly SurfaceItem[],t:Text) {
  return `${button}${panel} ${dialog} aria-label="${t('open',{label:o.label})}">${mark('search',21)}
    <span>${escape(o.label)}</span><kbd>${mark('command',14)} ${t('shortcut',{},'K')}</kbd></button>${output}
    ${modal(o,t,`<div class="vq-sf-search">${mark('search')}<input type="search" aria-label="${t('search')}" placeholder="${t('placeholder',{},'')}" autocomplete="off">
      ${button}data-clear-search aria-label="${t('clear')}" data-vq-tip="${t('clear')}" hidden>${mark('close',16)}</button></div>
      <div class="vq-sf-results">${list.map(it=>`${button}${row} data-pick ${value(it)}>
        ${mark(it.icon)}${caption(it)}${mark('right',14)}</button>`).join('')}
        <p role="status" hidden>${t('empty',{},'')}</p></div>`)}`
}

function share(o:SurfaceOptions, list:readonly SurfaceItem[],t:Text) {
  return `<div class="vq-sf-postcard">${art(list[0]!,1)}
    ${button}${control} ${dialog}>${mark('share')}${t('open',{},'')}</button></div>${output}
    ${modal(o,t,`<div class="vq-sf-preview">${art(list[0]!,1)}
      ${caption({label:o.label,detail:o.description ?? ''})}</div>
      <textarea readonly aria-label="${t('content')}" rows="3">${escape(o.shareText ?? o.label)}</textarea>
      <div class="vq-sf-options">${button}data-copy ${control}>${mark('copy')}${t('copy',{},'')}</button>
      ${button}data-download ${control}>${mark('download')}${t('download',{},'')}</button></div>
      <output data-result aria-live="polite"></output>`)}`
}

function notifications(o:SurfaceOptions, list:readonly SurfaceItem[],t:Text) {
  return `<div ${panel}><div class="vq-sf-bar">${mark('bell')}<strong>${escape(o.label)}</strong>
    <output aria-label="${t('unread')}" aria-live="polite">${list.length}</output>
    ${button}data-read>${t('all')}</button></div>
    ${list.map(it=>`<details ${row} ${value(it)}><summary>${mark(it.icon ?? 'person')}<span>${escape(it.label)}</span><i role="img" aria-label="${t('unread')}"></i>${mark('down',16)}</summary>
      <div class="vq-sf-reveal"><p>${escape(it.detail ?? '')}</p></div></details>`).join('')}</div>`
}

function wizard(o:SurfaceOptions, list:readonly SurfaceItem[],t:Text) {
  const track = list.map((it,i)=>`<i ${!i?'data-done':''}></i>`).join('')
  const steps = list.map((it,i)=>`<section ${i?'hidden':''}><strong>${escape(it.label)}</strong>
    <div class="vq-sf-options" role="group" aria-label="${escape(it.label)}">${(it.choices?.length ? it.choices : [it.detail ?? it.label]).map((op,j)=>
      `${button}data-choice aria-pressed="${!j}" tabindex="${j?-1:0}"><i class="vq-crystal" aria-hidden="true"></i>${escape(op)}</button>`).join('')}</div></section>`).join('')
  return `<div ${panel}><div class="vq-sf-bar"><strong>${escape(o.label)}</strong>
    <output aria-live="polite">${t('count',{index:1,total:list.length},'1')}</output></div>
    <div class="vq-sf-track" aria-hidden="true">${track}</div><div data-steps>${steps}
    <section hidden><strong>${t('done',{},'')}</strong><p></p></section></div>
    <div class="vq-sf-options">${button}data-prev disabled>${t('previous')}</button>
      ${button}data-next ${accent}>${t(list.length>1?'next':'finish')}</button></div></div>`
}

function initial(o:SurfaceOptions, list:readonly SurfaceItem[]) {
  const i = o.initial ?? 0
  return Number.isInteger(i) && i >= 0 && i < list.length ? i : 0
}
function carousel(o:SurfaceOptions, list:readonly SurfaceItem[],t:Text) {
  const active = initial(o,list)
  return `<div class="vq-sf-postcard" aria-roledescription="${t('role',{},'')}" role="region" aria-label="${escape(o.label)}">
    <div data-slides>${list.map((it,i)=>`<div ${i===active?'':'hidden'}>${art(it,i)}</div>`).join('')}</div>
    <div ${panel}>
      ${button}${row} data-back aria-label="${t('previous')}">${mark('left',18)}</button>
      <output aria-live="polite">${list.map((it,i)=>`<span ${i===active?'':'hidden'}>${escape(it.label)}<small>${t('count',{index:i+1,total:list.length},String(i+1))}</small></span>`).join('')}</output>
      ${button}${row} data-ahead aria-label="${t('next')}">${mark('right',18)}</button></div></div>`
}

function dial(o:SurfaceOptions, list:readonly SurfaceItem[]) {
  return `<div class="vq-sf-postcard">${art(list[0]!,2)}
    <div data-quick hidden>${list.map(it=>`${button}${control} ${value(it)} aria-label="${escape(it.label)}" data-vq-tip="${escape(it.label)}" aria-pressed="false">${mark(it.icon)}</button>`).join('')}</div>
    ${button}${accent} data-trigger aria-label="${escape(o.label)}" data-vq-tip="${escape(o.label)}" aria-expanded="false">${mark('plus',25)}</button>
    <output ${control} aria-live="polite">${escape(o.description ?? '')}</output></div>`
}

function dock(o:SurfaceOptions, list:readonly SurfaceItem[]) {
  const active=initial(o,list)
  return `<div data-pages>${list.map((it,i)=>`<div ${i===active?'':'hidden'}>${caption(it)}</div>`).join('')}</div>
    <div ${panel} role="toolbar" aria-label="${escape(o.label)}">${list.map((it,i)=>`
      ${button}${value(it)} aria-label="${escape(it.label)}" data-vq-tip="${escape(it.label)}" aria-pressed="${i===active}" tabindex="${i===active?0:-1}">
        ${i===active?`<i ${control} data-cursor aria-hidden="true"></i>`:''}${mark(it.icon,23)}</button>`).join('')}
    </div>`
}

function viewer(o:SurfaceOptions, list:readonly SurfaceItem[],t:Text) {
  const item = list[0]!
  return `<div class="vq-sf-postcard">${art(item,1)}
    ${button}${control} ${dialog} aria-label="${t('open',{label:o.label})}">${mark('expand')}${escape(o.label)}</button></div>
    ${modal(o,t,`<div tabindex="0" role="group" data-viewport aria-label="${t('viewport')}">${art(item,1)}</div>
      <div ${control} role="group" aria-label="${t('zoom')}">
        ${button}${row} data-out aria-label="${t('out')}" disabled>${mark('minus')}</button>
        <output>${t('percent',{value:100},'100')}</output>${button}${row} data-in aria-label="${t('in')}">${mark('plus')}</button>
        ${button}${row} data-fit aria-label="${t('fit')}">${mark('fit')}</button></div>`)}`
}

function accordion(o:SurfaceOptions,list:readonly SurfaceItem[]) {
  return `<div ${panel}>${list.map((it,i)=>`<details ${row} ${value(it)} ${i===initial(o,list)?'open':''}>
    <summary>${mark(it.icon ?? 'folder')}<span>${escape(it.label)}</span>${mark('down',16)}</summary>
    <div class="vq-sf-reveal"><p>${escape(it.detail ?? '')}</p></div></details>`).join('')}</div>`
}

function inspector(o:SurfaceOptions,list:readonly SurfaceItem[],t:Text,slider:InspectorSlider,copy:Copy) {
  function field(name:'radius'|'saturation',max:number,initial:number) {
    const label=word(copy,name,{},o.label)
    const unit=word(copy,name+'Unit')
    const options={name,label,unit,min:0,max,value:initial,step:1,entryLabel:word(copy,'entry')}
    return `<div data-field="${name}">${slider(options)}</div>`
  }
  return `<div class="vq-sf-postcard">${art(list[0]!,0)}
    ${button}${panel} ${dialog}>${mark('panel')}<span>${escape(o.label)}</span></button></div>
    ${modal(o,t,`<div data-example>${art(list[0]!,0)}</div>
      <label>${t('name')}<input type="text" maxlength="36" value="${escape(o.label)}"></label>
      ${field('radius',56,18)}
      ${field('saturation',180,100)}
      <div class="vq-sf-options">${button}data-revert>${t('reset')}</button>${button}data-apply ${accent}>${t('apply')}</button></div>`)}`
}

export function renderSurface(options:SurfaceOptions, copy:Copy, slider:InspectorSlider) {
  const {kind,label}=options
  const list=options.items?.length ? options.items : [{label}]
  const render={ sheet, actions, commands, share, notifications, wizard, carousel, dial, dock, viewer, accordion, inspector }
  if (!Object.prototype.hasOwnProperty.call(render,kind)) throw new RangeError('Unknown surface kind')
  const t:Text=(key,vars,fallback=label)=>escape(word(copy,key,vars,fallback))
  return `<div class="vq-sf" data-vq-surface="${kind}" ${copyAttr(copy)} role="group" aria-label="${escape(label)}">
    ${render[kind](options,list,t,slider,copy)}</div>`
}
