import { motionAllowed, watchMotion } from '../../packages/dom/preferences.js'
import { anchorMorph } from '../../packages/dom/morph.js'
import { travel, stopSurface } from '../../packages/dom/presence.js'
import { seatCurve, revealCurve, glideCurve, contactCurve } from '../../packages/tokens/timing.js'

type Rect = DOMRectReadOnly
type Slots = Map<Element,Rect>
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
  const r=node.getBoundingClientRect()
  if(r.width>1 && r.height>1 && r.bottom>0 && r.y<innerHeight && r.right>0 && r.x<innerWidth) return r
  return undefined
}
function slots(root:HTMLElement):Slots {
  const boxes:Slots=new Map()
  const selectors=root.dataset.scene ?
    '.song-cover,.song-row,.var-example,#doc-paper,#doc-inspector:not([inert]),#pjt-tree:not([inert]),#pjt-editor,#pjt-canvas:not([inert])':
    '.lab-section:not([hidden]) .lab-card:not([hidden]),#lab-empty:not([hidden]),#lab-hero:not([hidden])'
  for(const node of root.querySelectorAll(selectors)){
    const r=visible(node)
    if(r) boxes.set(node,r)
    if(boxes.size>=18)break
  }
  return boxes
}
const clamp=(n:number,limit:number)=>Math.max(-limit,Math.min(n,limit))
function nearest(pool:Slots,to:Rect) {
  let best:Element|undefined, cost=Infinity
  for(const [e,r] of pool) {
    const d=Math.hypot(to.left-r.left,to.top-r.top)+.32*Math.hypot(to.width-r.width,to.height-r.height)
    if(d<cost){ cost=d;best=e }
  }
  const pick=best && pool.get(best)
  if(best)pool.delete(best)
  return pick
}

function move(play:Play,el:Element,from:Rect|undefined,to:Rect,same:boolean) {
  const dx=from?from.left-to.left:0,dy=from?from.top-to.top:12
  const sx=from?from.width/to.width:1,sy=from?from.height/to.height:1
  if(same && Math.abs(dx)+Math.abs(dy)<.45 && Math.abs(sx-1)+Math.abs(sy-1)<.004) return
  const x=same?dx:clamp(dx,Math.min(42,.13*to.width))
  const y=same?dy:clamp(dy,Math.min(24,.12*to.height))
  const duration=Math.min(386,234+7*Math.sqrt(Math.hypot(x,y)))
  const scale=(v:number)=>Math.max(.82,Math.min(1.14,v))
  const entry=same?'1 1':scale(sx*.954)+' '+scale(sy*.92)
  const card=el.matches('.lab-card')
  const first={translate:x+'px '+y+'px',scale:entry,transformOrigin:'0 0',opacity: same ? 1 : from && card ? .81 : .18}
  const end={translate:'0px 0px',scale:'1 1',transformOrigin:'0 0',opacity:1}
  if(!same || Math.abs(sx-1)+Math.abs(sy-1)>.03) {
    const w=from?Math.min(to.width,from.width):to.width*.76
    const h=from?Math.min(to.height,from.height):to.height*.5
    const right=to.width-w, bottom=to.height-h
    const r=getComputedStyle(el).borderTopLeftRadius
    const inset='inset(0px '+right+'px '+bottom+'px 0px round '+(same?r:'36px')+')'
    play(el,[{...first,clipPath:inset},{...end,clipPath:'inset(0px 0px 0px 0px round '+r+')'}],
      duration,same?seatCurve:glideCurve,same?'vq-match':'vq-swap')
  } else play(el,[first,end],duration,seatCurve,'vq-match')
  if(!same && card) {
    const label=el.querySelector('.lab-heading')!
    play(label,[{opacity:.12,translate:'0 4px'},{opacity:1,translate:'0 0'}],duration*.79,seatCurve,'vq-label')
    const stage=el.querySelector('.lab-stage')!
    play(stage,[{opacity:0,translate:'0 9px'},{opacity:0,offset:.14},{opacity:1,translate:'0 0'}],
      duration,seatCurve,'vq-content')
  }
}

// Keep surviving cards by identity. Only the unused boxes can become a
// destination for a new card. Never capture private editor or form contents.
export function galleryMotion(root:HTMLElement,signal:AbortSignal) {
  const {play,cancel}=timeline(signal)
  let inside=false
  const stop=()=>cancel()
  window.addEventListener('resize',stop,{signal})
  root.addEventListener('pointerdown',e=>{
    if((e.target as Element)?.closest('.lab-card,#lab-studio')) stop()
  },{capture:true,signal})
  return (change:()=>void,anchor=false)=>{
    if(anchor){cancel();return change()}
    if(inside || !document.documentElement.dataset.ready || !motionAllowed()) return change()
    const before=slots(root), top=scrollY
    const title=root.querySelector('#lab-title')!
    const heading=title.textContent
    const bar=root.querySelector('#lab-scene-tools')!
    const tool=visible(bar)
    cancel()
    inside=true
    try{change()} finally{inside=false}
    const after=slots(root)
    // Returning to the top changes the viewport's coordinate space. A card
    // from the row above the old anchor must not fly across the new buttons.
    // Keep their hit boxes at the destination throughout the reveal.
    const jump=Math.abs(scrollY-top)
    if(jump>1) {
      const duration=158+54*Math.min(1,jump/innerHeight)
      for(const [el] of after) play(el,[{opacity:.72},{opacity:1}],duration,revealCurve,'vq-return')
      return
    }
    const pool=new Map(before), matches:Slots=new Map()
    // In a category switch the outgoing page may expose a sliver of the
    // next row. Pulling that row through the others would leave an empty
    // viewport. Let nearby positions exchange their content in that case.
    for(const [el,r] of after) {
      const prev=before.get(el)
      if(!prev || Math.abs(prev.y-r.y)>innerHeight*.42 && title.textContent!==heading)continue
      matches.set(el,prev)
      pool.delete(el)
    }
    for(const [el,r] of after) {
      const prior=matches.get(el)
      move(play,el,prior??nearest(pool,r),r,!!prior)
    }
    if(title.textContent!==heading) {
      play(title,[{clipPath:'inset(0 42% 0 0 round 12px)',opacity:.24},{clipPath:'inset(0 0% 0 0 round 0)',opacity:1}],215,revealCurve,'vq-heading')
      const end=visible(bar)
      if(end)move(play,bar,tool,end,false)
    }
  }
}

// A cover can be visible more than once. Pair a record with the same
// track in the list and let the secondary occurrence arrive locally.
export function albumMotion(root:HTMLElement,signal:AbortSignal) {
  const {play,cancel}=timeline(signal)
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
    if(!motionAllowed())return change()
    const before=scan()
    cancel()
    change()
    const after=scan()
    const longest=Math.max(0,...Array.from(after,([key,{r}])=>{
      const start=before.get(key)?.r
      return start ? Math.hypot(start.x-r.x,start.y-r.y) : 0
    }))
    const ms=Math.min(412,229+6*Math.sqrt(longest))
    const captions=(el:Element)=>play(el,[{opacity:0,translate:'0 6px'},
      {opacity:0,offset:.82},{opacity:1,translate:'0 0'}],ms,seatCurve,'vq-caption')
    for(const [key,{node,r}] of after){
      const match=before.get(key)
      if(!match)continue
      const dx=match.r.x-r.x,dy=match.r.y-r.y,s=match.r.width/r.width
      if(Math.abs(dx)+Math.abs(dy)+Math.abs(s-1)<.2)continue
      const from={translate:dx+'px '+dy+'px',scale:String(s),transformOrigin:'0 0',borderRadius:(s>1?10:5)/s+'px'}
      const rest={translate:'0 0',scale:'1',transformOrigin:'0 0',borderRadius:getComputedStyle(node).borderRadius}
      const middle={offset:.5,scale:String(s+(1-s)*(s>1 ? .68 : .32))}
      play(node,[from,middle,rest],ms,seatCurve,'vq-album')
      for(const text of node.closest('[data-song]')!.querySelectorAll('.song-caption,.song-album,.song-time,button[data-tool]')) captions(text)
    }
    if(longest>10)for(const node of covers()){
      if(node!==after.get(node.dataset.cover!)?.node && visible(node)) {
        play(node,[{scale:'.91',opacity:0},{opacity:0,offset:.61},{scale:'1',opacity:1}],ms,seatCurve,'vq-duplicate')
        if(node.nextElementSibling)captions(node.nextElementSibling)
      }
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

// The expanded text field keeps its final layout and caret from frame one.
export function searchMotion(toolbar:HTMLElement,signal:AbortSignal) {
  const {play,cancel}=timeline(signal)
  const field=toolbar.querySelector('.lab-search')!
  return (state:boolean)=>{
    if(state===toolbar.classList.contains('searching')) return
    const start=visible(field)
    cancel()
    toolbar.classList.toggle('searching',state)
    const end=visible(field)
    if(!start||!end||Math.abs(start.width-end.width)<1)return
    if(state){
      const l=Math.max(0,start.left-end.left), r=Math.max(0,end.right-start.right)
      play(field,[{clipPath:'inset(0 '+r+'px 0 '+l+'px round 22px)'},{clipPath:'inset(0 0 0 0 round 22px)'}],305,glideCurve,'vq-search')
    }else play(field,[{scale:'1.16 .9'},{scale:'1 1'}],178,contactCurve,'vq-search')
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
    if(source?.getBoundingClientRect().width)anchorMorph(panel,source)
    panel.setAttribute('data-flight','')
    travel(panel,'panel',visible,done)
  }
}

export function sectionMotion(signal:AbortSignal) {
  const {play,cancel}=timeline(signal)
  return (target:HTMLElement,source:Element|null)=>{
    const box=target.getBoundingClientRect(), origin=source?.getBoundingClientRect()
    cancel()
    if(!box.width || !box.height || !origin?.width)return
    const offset=Math.min(box.width,Math.max(0,origin.left+origin.width/2-box.left))
    const left=Math.max(0,offset-origin.width*.6)
    const right=Math.max(0,box.width-offset-origin.width*.6)
    const clip='inset(0 '+right+'px '+Math.min(96,box.height*.35)+'px '+left+'px round 16px)'
    play(target,[{clipPath:clip,opacity:.23},{clipPath:'inset(0 0px 0px 0px round 0px)',opacity:1}],
      Math.min(308,193+3.8*Math.sqrt(box.width)),revealCurve,'vq-section')
  }
}
