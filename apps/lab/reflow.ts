import { glassAllowed, motionAllowed, watchMotion } from '../../packages/dom/preferences.js'
import { anchorMorph } from '../../packages/dom/morph.js'
import { travel, stopSurface } from '../../packages/dom/presence.js'
import { motionPlan, visibleBox, tabMotion } from '../../packages/dom/transitions.js'
import { seatCurve, revealCurve, adaptive } from '../../packages/tokens/timing.js'

type Rect = DOMRectReadOnly
type Slots = Map<Element,{rect:Rect, content:Element|null, opacity:number}>
type Flight = {from:Rect, to:Rect, duration:number}
type Play = (el:Element,keys:Keyframe[],ms:number,curve:string,id:string)=>void
function timeline(signal:AbortSignal) {
  const live=new Set<Animation>()
  function cancel(){for (const a of live) a.cancel();live.clear()}
  const play:Play=(el,frames,duration,easing,id)=>{
    if(signal.aborted || !motionAllowed() || !el.animate) return
    const a=el.animate(frames,{duration,easing})
    a.id=id
    live.add(a)
    const done=()=>live.delete(a)
    void a.finished.then(done,done)
    watchMotion(a)
  }
  signal.addEventListener('abort',cancel,{once:true})
  return {cancel,play}
}
function visible(node:Element) {
  const r = node.getBoundingClientRect()
  return r.width>1 && r.height>1 && visibleBox(r) ? r : undefined
}

function fade(play:Play, el:Element, duration:number, id:string, opacity=.72) {
  play(el,[{opacity},{opacity:1}],duration,revealCurve,id)
}

// Only follow a card when its contents survive the update. A new example
// in an existing card should appear locally, without inheriting its travel.
function slots(root:HTMLElement):Slots {
  const boxes:Slots = new Map()
  const selectors = root.dataset.scene ? '#lab-studio' :
    '.lab-section:not([hidden]) .lab-card:not([hidden]),#lab-empty:not([hidden]),#lab-hero:not([hidden])'
  for (const node of root.querySelectorAll(selectors)) {
    const rect = visible(node)
    if (!rect) continue
    const content = (node.querySelector(':scope > .lab-stage') ?? node).firstElementChild
    boxes.set(node,{rect,content,opacity:Number(getComputedStyle(node).opacity)})
    if (boxes.size >= 18) break
  }
  return boxes
}

// Find the part of each moving rectangle's path that crosses the new card's
// centre. Bring the new content in as that rectangle clears its position.
function clearance(target:Rect, flights:Flight[]) {
  let wait = 0
  for (const {from,to,duration} of flights) {
    let enter = 0, exit = 1
    function intersect(point:number, start:number, end:number, size:number) {
      const delta = end - start
      if (Math.abs(delta) < .5) {
        if (point < start || point > start + size) exit = -1
        return
      }
      const a = (point-start-size)/delta, b = (point-start)/delta
      enter = Math.max(enter,Math.min(a,b))
      exit = Math.min(exit,Math.max(a,b))
    }
    intersect(target.left+target.width/2,from.left,to.left,to.width)
    intersect(target.top+target.height/2,from.top,to.top,to.height)
    if (exit > enter) wait = Math.max(wait,Math.min(duration-adaptive.exit,.7*exit*duration))
  }
  return wait
}

function transition(play:Play, before:Slots, after:Slots, jumped:boolean, clip:Rect) {
  const flights:Flight[] = []
  const plans = Array.from(after,([el,slot])=>{
    const old = before.get(el)
    const from = old?.content === slot.content ? old : undefined
    const to = slot.rect
    const {mode,duration} = motionPlan('gallery',from?.rect,to,clip,jumped)
    if (mode === 'move' && from) flights.push({from:from.rect,to,duration})
    return {el,from,to,mode,duration}
  })
  for (const {el,from,to,mode,duration} of plans) {
    if (mode === 'fade') {
      const wait = !from && el.matches('.lab-card') ? clearance(to,flights) : 0
      if (wait > 0) {
        const total = wait + adaptive.exit
        play(el,[{opacity:0},{opacity:0,offset:wait/total,easing:revealCurve},{opacity:1}],total,'linear','vq-swap')
      } else fade(play,el,duration,jumped?'vq-return':'vq-swap',from && from.opacity<1 ? from.opacity : .72)
      continue
    }
    if (!from) continue
    const x = from.rect.left-to.left, y = from.rect.top-to.top
    if (mode === 'move' && Math.hypot(x,y)>=.5) {
      play(el,[{translate:x+'px '+y+'px',opacity:from.opacity},{translate:'0 0',opacity:1}],duration,seatCurve,'vq-match')
    } else if (from.opacity<1 && visibleBox(to,clip)) fade(play,el,adaptive.exit,'vq-swap',from.opacity)
  }
}

export function galleryMotion(root:HTMLElement,signal:AbortSignal) {
  const {play,cancel}=timeline(signal)
  let inside=false
  const title=root.querySelector('#lab-title')!
  const tools=root.querySelector('#lab-scene-tools')!
  const toolbar=root.querySelector('.lab-toolbar')!
  window.addEventListener('resize',cancel,{signal})
  for (const type of ['pointerdown','focusin']) root.addEventListener(type,e=>{
    if ((e.target as Element)?.closest('.lab-card,#lab-studio,#lab-rail')) cancel()
  },{capture:true,signal})
  return (change:()=>void,anchor=false)=>{
    if (inside) return change()
    if (anchor || signal.aborted || !document.documentElement.dataset.ready || !motionAllowed()) {
      cancel()
      return change()
    }
    const before=slots(root), x=scrollX, y=scrollY, heading=title.textContent
    cancel()
    inside=true
    try { change() } finally { inside=false }
    const after=slots(root)
    const jumped=Math.abs(scrollY-y)>1 || Math.abs(scrollX-x)>1
    const top=toolbar.getBoundingClientRect().bottom
    transition(play,before,after,jumped,new DOMRect(0,top,innerWidth,Math.max(0,innerHeight-top)))
    if (title.textContent!==heading) {
      if (visible(title)) fade(play,title,adaptive.fade,'vq-heading')
      if (visible(tools)) fade(play,tools,adaptive.fade,'vq-tools')
    }
  }
}

// Hide only the labels a travelling cover would cross.
function captions(root:HTMLElement,paths:[Rect,Rect][],duration:number,play:Play) {
  if (!paths.length) return
  const labels=root.querySelectorAll('.song-caption,.song-album,.song-time,[data-song] button[data-tool]')
  for (const label of labels) {
    const box=visible(label)
    if (!box || !paths.some(([a,b])=>box.right>Math.min(a.left,b.left) && box.left<Math.max(a.right,b.right) &&
      box.bottom>Math.min(a.top,b.top) && box.top<Math.max(a.bottom,b.bottom))) continue
    play(label,[{opacity:0},{opacity:0,offset:.82},{opacity:1}],duration,seatCurve,'vq-caption')
  }
}

// A cover can be visible more than once. Pair a record with the same
// track in the list and let the secondary occurrence arrive locally.
export function albumMotion(root:HTMLElement,signal:AbortSignal) {
  const {play,cancel}=timeline(signal)
  root.addEventListener('pointerdown',cancel,{capture:true,signal})
  root.addEventListener('focusin',cancel,{signal})
  window.addEventListener('resize',cancel,{signal})
  const covers=()=>[...root.querySelectorAll<HTMLImageElement>('[data-song] .song-play img')]
  function scan() {
    const data=new Map<string,{node:HTMLImageElement,r:Rect}>()
    for(const node of covers()) {
      const r=visible(node),key=node.dataset.cover
      if(r && key && !data.has(key)) data.set(key,{node,r})
    }
    return data
  }
  return (change:()=>void)=>{
    if(signal.aborted || !motionAllowed()) { cancel(); return change() }
    const before=scan(), scroll=scrollY
    cancel()
    change()
    const after=scan()
    if (Math.abs(scrollY-scroll)>1) {
      for (const {node} of after.values()) fade(play,node,adaptive.fade,'vq-return')
      return
    }
    const longest=Math.max(0,...Array.from(after,([key,{r}])=>{
      const start=before.get(key)?.r
      return start ? Math.hypot(start.x-r.x,start.y-r.y) : 0
    }))
    const ms=Math.min(340,adaptive.change+6*Math.sqrt(longest))
    const paths:[Rect,Rect][]=[]
    for(const [key,{node,r}] of after){
      const match=before.get(key)
      if(!match)continue
      const dx=match.r.x-r.x,dy=match.r.y-r.y,s=match.r.width/r.width
      if(Math.abs(dx)+Math.abs(dy)+Math.abs(s-1)<.2)continue
      paths.push([match.r,r])
      const from={translate:dx+'px '+dy+'px',scale:String(s),transformOrigin:'0 0',borderRadius:(s>1?10:5)/s+'px'}
      const rest={translate:'0 0',scale:'1',transformOrigin:'0 0',borderRadius:getComputedStyle(node).borderRadius}
      const middle={offset:.5,scale:String(s+(1-s)*(s>1 ? .68 : .32))}
      play(node,[from,middle,rest],ms,seatCurve,'vq-album')
    }
    captions(root,paths,ms,play)
    if(longest>10)for(const node of covers()){
      if(node!==after.get(node.dataset.cover!)?.node && visible(node)) fade(play,node,adaptive.fade,'vq-duplicate')
    }
  }
}

export function edgeMotion(side:HTMLElement,plate:HTMLElement,trigger:HTMLElement,signal:AbortSignal) {
  const clear=()=>{stopSurface(plate);side.removeAttribute('data-morph')}
  signal.addEventListener('abort',clear,{once:true})
  return (open:boolean,enabled:boolean,finish:()=>void)=>{
    if(!enabled || !motionAllowed() || !plate.animate) {clear();return finish()}
    side.setAttribute('data-morph','')
    if(open)anchorMorph(plate,trigger)
    travel(plate,'panel',open,()=>{
      side.removeAttribute('data-morph')
      finish()
    })
  }
}

// Only the highlight travels. The new hit area and caret are ready immediately.
export function searchMotion(toolbar:HTMLElement,signal:AbortSignal) {
  const {play,cancel}=timeline(signal)
  const field=toolbar.querySelector('.lab-search')!
  const rim=field.querySelector('.lab-search-rim')!
  window.addEventListener('resize',cancel,{signal})
  return (state:boolean)=>{
    if(state===toolbar.classList.contains('searching')) return
    const start=glassAllowed() && visible(rim)
    const glow=start && Number(getComputedStyle(rim).opacity)
    cancel()
    toolbar.classList.toggle('searching',state)
    const end=start && visible(rim)
    if(!start||!end||Math.abs(start.width-end.width)<1)return
    const move='translate('+(start.x-end.x)+'px,'+(start.y-end.y)+'px)'
    const size=' scale('+start.width/end.width+','+start.height/end.height+')'
    play(rim,[{transform:move+size,opacity:glow||.5},{transform:'none',opacity:0}],
      adaptive.change,seatCurve,'vq-search-rim')
  }
}

// A docked inspector is laid out even while inert. The attribute temporarily
// cancels its hidden pose. Its document/preview can reflow independently.
export function dockMotion(panel:HTMLElement,signal:AbortSignal) {
  let shown:boolean|undefined
  const done=()=>panel.removeAttribute('data-flight')
  const stop=()=>{stopSurface(panel);done()}
  signal.addEventListener('abort',stop,{once:true})
  window.addEventListener('resize',stop,{signal})
  return (visible:boolean,source:Element|null)=>{
    const before=shown
    shown=visible
    if(before===undefined || before===visible || signal.aborted || !motionAllowed()) return
    anchorMorph(panel,source)
    panel.setAttribute('data-flight','')
    travel(panel,'panel',visible,done)
  }
}

export function sectionMotion(signal:AbortSignal) {
  const change=tabMotion(signal)
  return (target:HTMLElement,source:Element|null)=>{
    if (source?.isConnected && !target.closest('[data-flight]')) change(target)
  }
}
