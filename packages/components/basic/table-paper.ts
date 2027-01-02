import type { GlassScene } from '../shared/scene.js'

// Read only the registered paper under the label. The dead band prevents
// ink flipping between frames as a row moves across a bright wave.
function ink(scene:GlassScene,x:number,y:number,w:number,h:number,previous?:string) {
  const {source,card,zoom,crop}=scene
  const start=x+card.width*(zoom-1)*crop, scale=source.width/(card.width*zoom)
  let luma=0
  for (let row=0;row<3;row++) for (let col=0;col<9;col++) {
    const u=Math.max(0,Math.min(source.width-1,Math.floor((start+w*(.1+col*.1))*scale)))
    const v=Math.max(0,Math.min(source.height-1,Math.floor((y+h*(.3+row*.2))*source.height/card.height)))
    const i=(v*source.width+u)*4
    luma+=.213*source.data[i]!+.715*source.data[i+1]!+.072*source.data[i+2]!
  }
  return luma/27 < (previous==='white' ? 138 : 118) ? 'white' : 'black'
}

const pair=(x:number,y:number)=>x+'px '+y+'px'

// Restore the part of the photograph occluded by each sticky cell. A
// translucent header would also transmit the scrolling text behind it.
// Reuse the original CSS image and rim. No bitmap work on scroll or sort.
export function tablePaper(port:HTMLElement,box:DOMRect,scene:GlassScene,aspect:number) {
  if (!port.matches('.vq-nav-table,.vq-data-scroll')) return
  const {card,zoom,crop}=scene
  // Original photographs use cover. The shared print stretches across
  // the frame and can be cropped from either end in both gallery views.
  const w=aspect>0 ? Math.max(card.width,card.height*aspect) : card.width*zoom
  const h=aspect>0 ? w/aspect : card.height
  const left=(card.width-w)*(aspect>0 ? .5 : crop),top=(card.height-h)/2
  const x=box.left-card.left,y=box.top-card.top
  port.style.setProperty('--vq-paper-size',pair(w,h))
  port.style.setProperty('--vq-port-size',pair(box.width,box.height))
  // Until horizontal scrolling actually occludes the row, let all three
  // columns see the same print. No per-row reads during vertical scrolling.
  const files=port.closest('.vq-files')
  let pinned=false
  function position() {
    if (files && pinned && !port.scrollLeft) {
      for (const cell of port.querySelectorAll('tbody th')) cell.removeAttribute('data-vq-pin')
    }
    pinned = !files || !!port.scrollLeft
    const bounds=port.getBoundingClientRect()
    const cells=Array.from(port.querySelectorAll<HTMLElement>(pinned ? 'thead th,tbody th' : 'thead th'),
      cell=>({cell,rect:cell.getBoundingClientRect()}))
    // The sticky header clips the start of the scrolling body. Reserve
    // diffusion only for rows that can paint, including partial edge rows.
    const start=cells[0]?.rect.bottom ?? bounds.top
    const end=bounds.top+port.clientTop+port.clientHeight
    for(const {cell,rect} of cells) {
      if(files && (rect.bottom<=start || rect.top>=end) && cell.closest('tbody')) {
        cell.removeAttribute('data-vq-pin')
        continue
      }
      const dx=bounds.left-rect.left,dy=bounds.top-rect.top
      const offset=pair(dx,dy)
      if(cell.dataset.vqPin && cell.style.getPropertyValue('--vq-cell-port')===offset)continue
      cell.style.setProperty('--vq-cell-port',offset)
      cell.style.setProperty('--vq-cell-paper',pair(dx-x+left,dy-y+top))
      const next=ink(scene,x-dx,y-dy,rect.width,rect.height,cell.dataset.vqPin)
      if(cell.dataset.vqPin!==next)cell.dataset.vqPin=next
    }
  }
  position()
  port.addEventListener('scroll',position,{passive:true})
  return {position,release() {
    port.removeEventListener('scroll',position)
    port.style.removeProperty('--vq-paper-size')
    port.style.removeProperty('--vq-port-size')
    for(const cell of port.querySelectorAll<HTMLElement>('th[style*="--vq-cell-port"]')) {
      delete cell.dataset.vqPin
      cell.style.removeProperty('--vq-cell-paper')
      cell.style.removeProperty('--vq-cell-port')
    }
  }}
}
