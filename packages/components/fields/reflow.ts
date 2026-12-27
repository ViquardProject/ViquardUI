import { motionAllowed } from '../../dom/preferences.js'
import { contactCurve, glideCurve, seatCurve } from '../../tokens/timing.js'
import { feedback } from './motion.js'

type Play = ReturnType<typeof feedback>
type Place = {node:HTMLElement,key:string,box:DOMRect,list:Element|null,visible:boolean,flying:boolean,label:number,alpha:number}
const px=(v:number)=>v+'px'
const x=(r:DOMRect)=>r.x+r.width/2
const y=(r:DOMRect)=>r.y+r.height/2

// Rows have a stable application key. A tag may contain arbitrary user
// input so a disappearing tag leaves only its contour, never a text clone.
function positions(host:HTMLElement,moving:Map<string,HTMLElement>) {
  const items=host.querySelectorAll<HTMLElement>('[data-vf-at],[data-remove-tag],.vf-tag-editor,[data-vq-field=tags] > output')
  const bounds=new Map<Element,DOMRect>()
  return Array.from(items,node=>{
    const key=node.dataset.vfAt ?? (node.hasAttribute('data-remove-tag')?'tag:'+node.querySelector('span')!.textContent:
      node.matches('output')?'summary':'editor')
    const list=node.closest('.vf-list')
    const live=moving.get(key)??node
    const flying=live!==node
    const box=live.getBoundingClientRect()
    if(list&&!bounds.has(list)) bounds.set(list,list.getBoundingClientRect())
    const port=list&&bounds.get(list)
    const visible=flying||!port||y(box)>=port.top&&y(box)<=port.bottom
    const text=list&&visible&&live.querySelector('span')
    const label=text?x(text.getBoundingClientRect())-x(box):0
    const alpha=key.startsWith('tag:')?Number(getComputedStyle(live).opacity):1
    return {node,key,box,list,visible,flying,label,alpha}
  })
}

function overlay(host:HTMLElement,area:DOMRect,r:DOMRect) {
  const node=document.createElement('span')
  node.className='vf-flight'
  node.setAttribute('aria-hidden','true')
  Object.assign(node.style,{left:px(r.left-area.left),top:px(r.top-area.top),width:px(r.width),height:px(r.height)})
  host.append(node)
  return node
}

// Let a row cross the space between two independent clipped lists. The
// destination button owns focus immediately. Only the label and outline fly.
function cross(host:HTMLElement,area:DOMRect,prior:Place,next:Place,play:Play,moving:Map<string,HTMLElement>) {
  const {key,node,box}=next
  const a=prior.box
  const token=overlay(host,area,box)
  const label=document.createElement('span')
  label.textContent=node.querySelector('span')!.textContent
  token.append(label)
  const distance=Math.hypot(x(a)-x(box),y(a)-y(box))
  const ms=Math.min(342,190+11*Math.sqrt(distance))
  const dx=x(a)-x(box),dy=y(a)-y(box)
  const pose=(u:number,lift:number,spread:number)=>({
    translate:px(dx*(1-u))+' '+px(dy*(1-u)-lift),borderRadius:px(10+lift),
    width:px((a.width+(box.width-a.width)*u)*spread),
    height:px(a.height+(box.height-a.height)*u),
    marginLeft:px((box.width-(a.width+(box.width-a.width)*u)*spread)/2),
    marginTop:px((box.height-a.height)*(1-u)/2)
  })
  moving.set(key,token)
  const effect=play(token,[pose(0,0,1),{...pose(.45,Math.min(distance*.085,11),1.055),offset:.45},
    {...pose(.88,2,1),offset:.88,opacity:1},{...pose(1,0,1),opacity:0}],ms,seatCurve)
  play(label,[{translate:px(prior.label)},{translate:'0px'},{translate:px(next.label),offset:.88},
    {translate:px(next.label)}],ms,seatCurve)
  play(node,[{opacity:0},{offset:.82,opacity:0},{opacity:1}],ms,seatCurve)
  const cleanup=()=>{
    if(moving.get(key)===token)moving.delete(key)
    token.remove()
  }
  if(effect)void effect.finished.then(cleanup,cleanup)
  else cleanup()
}

// The input fills the trailing space in its row. On a line break, pass
// through the narrower of the two spaces. Shrink before going up, or
// descend before widening. The counter and card move with the input.
function tagPath(host:HTMLElement,height:number,end:number,editor:Place,slot:HTMLElement,play:Play) {
  const wrap=Math.abs(height-end)>3
  const narrow=editor.box.width>slot.getBoundingClientRect().width
  const turn=narrow ? .53 : .47
  const duration=wrap?292:248
  function glide(node:HTMLElement,from:Keyframe,corner:Keyframe,to:Keyframe) {
    if(!wrap)return play(node,[from,to],duration,glideCurve)
    return play(node,[{...from,easing:seatCurve},{...corner,easing:glideCurve,offset:turn},to],duration,'linear')
  }
  if(Math.abs(height-end)>.25){
    const start={height:px(height)},finish={height:px(end)}
    glide(host,start,narrow?start:finish,finish)
  }
  return (next:Place,before:Place|undefined)=>{
    const {node,key,box}=next
    const a=before?.box
    // New text is revealed in the space vacated by the editor. Never
    // draw another copy over a focused input, even with a multi-tag paste.
    if(!a) {
      const hidden={opacity:0,scale:'.87 .92',translate:'0 2px'}
      play(node,[hidden,{...hidden,offset:wrap ? .58 : .39,easing:seatCurve},
        {opacity:1,scale:1,translate:'0 0'}],duration,'linear')
      return
    }
    const resize=key==='editor'&&Math.abs(a.width-box.width)>.25
    const dx=resize&&getComputedStyle(node).direction==='rtl'?a.right-box.right:a.x-box.x
    const dy=a.y-box.y
    const alpha=before.alpha
    if(!resize&&alpha===1&&Math.hypot(dx,dy)<.25)return
    const start={translate:px(dx)+' '+px(dy),opacity:alpha}
    const finish={translate:'0px 0px',opacity:1}
    if(key==='editor'){
      const from={...start,width:px(a.width)},to={...finish,width:px(box.width)}
      glide(node,from,narrow?{...to,translate:'0px '+px(dy)}:{...from,translate:px(dx)+' 0px'},to)
    }else if(key==='summary'){
      glide(node,start,narrow?start:finish,finish)
    }else if(Math.abs(dy)>Math.min(a.height,box.height)/2) {
      // A retained tag that changes rows would cross the other labels.
      // Contract in the old row and reveal in the free slot.
      play(node,[start,{...start,opacity:0,scale:.9,offset:.24},
        {...finish,opacity:0,scale:.9,offset:.59,easing:seatCurve},finish],duration,'linear')
    }else glide(node,start,finish,finish)
  }
}

function moveItem(next:Place,before:Place|undefined,play:Play) {
  const {node,box}=next
  const a=before?.visible?before.box:undefined
  const dx=a?a.x-box.x:0,dy=a?a.y-box.y:4
  if(a&&Math.hypot(dx,dy)<.25)return
  const from={translate:px(dx)+' '+px(dy),opacity:a?1:0}
  const to={translate:'0 0',opacity:1}
  if(!a) {
    Object.assign(from,{clipPath:'inset(0 35% round 22px)'})
    Object.assign(to,{clipPath:'inset(0 0% round 22px)'})
  }
  play(node,[from,to],a?248:278,glideCurve)
}

export function reflow(host:HTMLElement,signal:AbortSignal) {
  const play=feedback(signal), moving=new Map<string,HTMLElement>()
  const retire=new Set<HTMLElement>()
  const clear=()=>{
    play.clear()
    for(const node of moving.values())node.remove()
    for(const node of retire)node.remove()
    moving.clear();retire.clear()
  }
  signal.addEventListener('abort',clear,{once:true})
  return (update:()=>void,animate=true)=>{
    if(!animate||signal.aborted||!motionAllowed()){clear();return update()}
    const old=new Map(positions(host,moving).map(item=>[item.key,item]))
    const editor=old.get('editor')
    const height=editor&&host.getBoundingClientRect().height
    // Capture the visible pose first, then stop every track, including text
    // in an outgoing flight and the editor that survives the update.
    clear()
    update()
    const end=height&&host.getBoundingClientRect().height
    const slot=editor&&host.querySelector<HTMLElement>('.vf-tag-editor')
    const tags=editor&&height&&end&&slot&&tagPath(host,height,end,editor,slot,play)
    const revised=positions(host,moving), area=host.getBoundingClientRect()
    if(!area.width||!area.height)return
    for(const next of revised){
      const {node,key,box,list,visible}=next
      const before=old.get(key)
      old.delete(key)
      if(!visible||!box.width)continue
      if(list && before?.visible && (list!==before.list || before.flying) && moving.size<10){
        cross(host,area,before,next,play,moving)
        continue
      }
      if(tags)tags(next,before)
      else moveItem(next,before,play)
    }
    for(const item of old.values())if(!item.list && item.visible && retire.size<4){
      const last=overlay(host,area,item.box)
      last.classList.add('vf-retire')
      retire.add(last)
      const effect=play(last,[{scale:1,opacity:.7},{scale:'.24 .61',opacity:0}],145,contactCurve)
      const done=()=>{retire.delete(last);last.remove()}
      if(effect)void effect.finished.then(done,done)
      else done()
    }
  }
}
