import { bindBoardTools, listen, type BoardHost } from '../../packages/components/data.js'
import { icon } from './icons.js'
import type { Demo } from './types.js'

// Only this host sees stroke data. The toolbar receives versioned bounds.
function writing(paper: SVGSVGElement, signal: AbortSignal, begin:()=>void, end:(stroke?:SVGPathElement)=>void) {
  let stroke: SVGPathElement | undefined, pointer = -1
  function append(event:PointerEvent) {
    if (!stroke || event.pointerId !== pointer) return
    const ctm = paper.getScreenCTM()
    if (!ctm) return
    const point = new DOMPoint(event.clientX,event.clientY).matrixTransform(ctm.inverse())
    const prior = stroke.getAttribute('d')
    stroke.setAttribute('d',(prior ? prior + ' L' : 'M') + point.x.toFixed(1) + ' ' + point.y.toFixed(1))
  }
  function finish(commit:boolean) {
    if (!stroke) return
    const item = stroke
    stroke = undefined
    if (paper.hasPointerCapture(pointer)) paper.releasePointerCapture(pointer)
    if (commit && item.getAttribute('d')?.includes('L')) end(item)
    else { item.remove(); end() }
  }
  paper.addEventListener('pointerdown',e=>{
    if (stroke || !e.isPrimary || e.button || !paper.setPointerCapture) return
    pointer = e.pointerId
    paper.setPointerCapture(pointer)
    begin()
    stroke = document.createElementNS('http://www.w3.org/2000/svg','path')
    paper.append(stroke)
    append(e)
  },{signal})
  paper.addEventListener('pointermove',append,{signal})
  paper.addEventListener('pointerup',e=>{
    if (e.pointerId === pointer) { append(e); finish(true) }
  },{signal})
  for (const type of ['pointercancel','lostpointercapture'] as const) {
    paper.addEventListener(type,e=>{ if (e.pointerId === pointer) finish(false) },{signal})
  }
  listen(signal,window,'blur',()=>finish(false))
  listen(signal,document,'visibilitychange',()=>finish(false))
  listen(signal,document,'keydown',e=>{ if (e.key==='Escape') finish(false) })
  signal.addEventListener('abort',()=>finish(false),{once:true})
}

function model(frame: HTMLElement, paper: SVGSVGElement, status: HTMLElement) {
  const strokes = Array.from(paper.querySelectorAll('path'))
  let current = strokes[0], version = 0, writing = false
  const host: BoardHost = {
    active: key => !!current && current.hasAttribute('data-'+key),
    snapshot() {
      const box = frame.getBoundingClientRect()
      const y = paper.getBoundingClientRect().top - box.top
      const visibleBottom = window.visualViewport ?
        window.visualViewport.offsetTop + window.visualViewport.height : innerHeight
      const bounds = current?.getBoundingClientRect()
      const selection = !bounds ? null : {
        left:bounds.left-box.left,right:bounds.right-box.left,top:bounds.top-box.top,bottom:bounds.bottom-box.top
      }
      return {version,writing,selection,commands:current ? ['bold','color','remove'] : [],
        available:{left:0,right:box.width,top:Math.max(y,(window.visualViewport?.offsetTop ?? 0)-box.top),
          bottom:Math.min(box.height,visibleBottom-box.top)}}
    },
    run(command,rev) {
      if (!current || version !== rev || writing) return
      if (command==='remove') {
        current.remove()
        strokes.splice(strokes.indexOf(current),1)
        select(strokes.at(-1))
      } else current.toggleAttribute('data-'+command)
    },
    restore() { paper.focus({preventScroll:true}) }
  }
  function select(next?: SVGPathElement) {
    current?.removeAttribute('data-active')
    current = next
    current?.setAttribute('data-active','')
    version++
    status.textContent = current ? '已选第 ' + (strokes.indexOf(current)+1) + ' 笔' : '未选择笔迹'
  }
  function choose(step=1) {
    if (writing || !strokes.length) return
    const from = current ? strokes.indexOf(current) : step < 0 ? 0 : -1
    select(strokes[(from + step + strokes.length) % strokes.length])
  }
  function complete(path?: SVGPathElement) {
    writing = false
    if (path) strokes.push(path)
    select(path ?? current)
  }
  select(current)
  return {host, choose, select, complete, busy:()=>writing, start:()=>{ writing = true; version++ }}
}

export const board: Demo = {
  id:'C36', title:'白板与选区浮条', name:'Selection Toolbar', wide:true,
  html:`<div class="vq-data vq-stack vq-board" data-private>
    <div class="vq-data-line">
      <button class="vq-btn" data-next>选择下一笔</button>
      <button class="vq-btn" data-clear>取消选择</button>
      <small role="status"></small>
    </div>
    <div data-frame>
      <div class="vq-format" role="toolbar" aria-label="选区工具">
        <button data-command="bold" class="vq-data-icon" aria-label="加粗">${icon('bold')}</button>
        <button data-command="color" class="vq-data-icon" aria-label="换色">${icon('sun')}</button>
        <button data-command="remove" data-action class="vq-data-icon" aria-label="删除笔迹">${icon('trash')}</button>
        <button class="vq-data-icon" aria-label="返回白板">${icon('x',17)}</button>
      </div>
      <svg data-paper viewBox="0 0 360 204" preserveAspectRatio="none" role="img" tabindex="0" aria-label="手绘白板">
        <path d="M49 135 Q90 158 150 129 T263 137"/>
        <path d="M126 38 Q152 27 171 52 Q197 21 224 38"/>
      </svg>
    </div>
    <small class="vq-muted">在白板上书写，方向键换笔，Esc 返回画布</small>
  </div>`,
  mount(root,signal) {
    const frame = root.querySelector<HTMLElement>('[data-frame]')!
    const paper = root.querySelector<SVGSVGElement>('[data-paper]')!
    const host = model(frame,paper,root.querySelector<HTMLElement>('[role=status]')!)
    const sync = bindBoardTools(frame.querySelector<HTMLElement>('[role=toolbar]')!,host.host,signal)
    writing(paper,signal,()=>{ host.start(); sync() },path=>{ host.complete(path); sync() })
    listen(signal,root.querySelector('[data-next]')!,'click',()=>{ host.choose(); sync() })
    listen(signal,root.querySelector('[data-clear]')!,'click',()=>{
      if (!host.busy()) { host.select(); sync() }
    })
    paper.addEventListener('keydown',e=>{
      if (e.key==='ArrowRight' || e.key==='ArrowLeft') {
        e.preventDefault()
        host.choose(e.key==='ArrowLeft' ? -1 : 1)
        sync()
      }
    },{signal})
  }
}
