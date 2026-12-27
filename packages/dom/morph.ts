// Shared geometry for discrete changes. A drag continues to own its pointer
// and value. No image of the page, text clone or duplicate control is needed.
import { motionAllowed, watchMotion } from './preferences.js'
import { seatCurve, expandCurve, revealCurve } from '../tokens/timing.js'

type Box = { x:number, y:number, w:number, h:number, r:number, corners:number[] }
type Pair = { source:Element, target:Element }
type Origin = { node:Element, frame:Box | undefined, pair:Pair|undefined }
type Artwork = { target:Element, from:Box, to:Box }
type Track = { source:Box, end:Box, a:number, b:number, clock:Animation, art:Artwork|undefined, content:Animation[] }
const anchors = /* @__PURE__ */ new WeakMap<HTMLElement,Origin>()
const tracks = /* @__PURE__ */ new WeakMap<HTMLElement,Track>()
const unit=(x:number)=>Math.min(1,Math.max(0,x))
const mix=(x:number,y:number,p:number)=>x+(y-x)*p
const ramp=(x:number)=>{ const t=unit(x); return t*t*(3-2*t) }

function frame(el:Element, seen=true):Box|undefined {
  const {x,y,width:w,height:h}=el.getBoundingClientRect()
  if(w<1 || h<1 || seen && (x+w<=0 || y+h<=0 || x>=innerWidth || y>=innerHeight)) return
  const s=getComputedStyle(el),size=Math.min(w,h)
  const corners=[s.borderTopLeftRadius,s.borderTopRightRadius,s.borderBottomRightRadius,s.borderBottomLeftRadius]
    .map(v=>Math.min((parseFloat(v)||0)*(v.endsWith('%')?size/100:1),size/2))
  return {x:x+w/2,y:y+h/2,w,h,r:corners[0]!,corners}
}

/** Register the visible control before transferring focus or moving it to
 * another container. The same element is measured again on dismissal. */
export function anchorMorph(panel:HTMLElement,source:Element|null|undefined,pair?:Pair) {
  if (!source || source===panel) anchors.delete(panel)
  else anchors.set(panel,{ node:source, frame:frame(source),pair })
}

// The background sampler works in settled CSS pixels. The interpolated
// border radius can be hundreds of local px under a small initial scale.
export function restingRadius(panel:HTMLElement) {
  return tracks.get(panel)?.end.r
}

function timing(spec:string) {
  const [a,b,c,d]=spec.slice(13,-1).split(',').map(Number) as [number,number,number,number]
  const at=(u:number,v:number,t:number)=>t*(3*(1-t)**2*u+3*(1-t)*t*v+t*t)
  return (p:number)=>{
    if (p<=0 || p>=1) return unit(p)
    let low=0,high=1
    for(let i=0;i<15;i++){
      const k=(low+high)/2
      if(at(a,c,k)<p) low=k
      else high=k
    }
    return at(b,d,(low+high)/2)
  }
}
const glide=/* @__PURE__ */timing(seatCurve), expand=/* @__PURE__ */timing(expandCurve)

// Couple the part of the travel caused by the size change to the
// corresponding edge. Otherwise an expanding rail runs above the viewport
// while the centre is still catching up with the height.
function aligned(start:number,end:number,amount:number,size:number,travel:number) {
  const distance=end-start
  const coupled=Math.sign(distance)*Math.min(Math.abs(distance),Math.abs(amount)*.5)
  return start+coupled*size+(distance-coupled)*travel
}

// Compress lightly towards a bead at the tap. Open the near edge first,
// allow a small crest, then land precisely on the untransformed element.
// Pixel radii are divided by both scales to keep corners circular.
type Correction={x:number,y:number,w:number,h:number}
function outline(source:Box,end:Box,t:number,small:boolean,correction?:Correction,remaining=0) {
  const travel=glide(t/.93)
  const lift=unit((t-.065)/.71)
  const body=expand(lift*ramp(lift*5))
  const rise=Math.sin(Math.PI*ramp(t/.29))
  const crest=Math.sin(Math.PI*ramp((t-.41)/.59))
  const wide=unit(Math.abs(end.w-source.w)/end.w)
  const tall=unit(Math.abs(end.h-source.h)/end.h)
  const k=small ? .45 : 1
  const w=Math.max(1,mix(source.w,end.w,body)*(1+k*(-.061*rise+.016*wide*crest))+(correction?.w??0)*remaining)
  const vertical=body*(1-.15*(1-body))
  const h=Math.max(1,mix(source.h,end.h,vertical)*(1+k*(.049*rise+.011*tall*crest))+(correction?.h??0)*remaining)
  const x=aligned(source.x,end.x,end.w-source.w,body,travel)+(correction?.x??0)*remaining
  const swing=k*Math.sign(end.y-source.y)*Math.min(6,Math.abs(end.y-source.y)*.1)*rise
  const y=aligned(source.y,end.y,end.h-source.h,vertical,travel)+swing+(correction?.y??0)*remaining
  const sx=w/end.w,sy=h/end.h
  const dx=x-end.x+(end.w-w)/2, dy=y-end.y+(end.h-h)/2
  const turn=glide(t),roll=k*Math.min(22,h*.18)*Math.sin(Math.PI*turn)
  const radius=end.corners.map((r,i)=>Math.min(w*.5,h*.5,mix(source.corners[i]!,r,turn)+roll))
  const transform='translate('+dx+'px,'+dy+'px) scale('+sx+','+sy+')'
  const radii=(factor:number)=>radius.map(r=>r/factor+'px').join(' ')
  const borderRadius=radii(sx)+' / '+radii(sy)
  const shell={ transformOrigin:'0 0', transform, borderRadius, opacity:ramp(t/.23) }
  // A full inverse would push headings outside a narrow shell. Match
  // both axes to the smaller one, then expose ink as it gains space.
  const fit=Math.min(1,sx,sy)
  const ink={ scale:fit/sx+' '+fit/sy, opacity:ramp((t-.22)/.365)*ramp((fit-.51)/.39) }
  return { shell,ink,x,y,w,h,sx,sy,t,art:{opacity:ramp(t/.37)} }
}

function artwork(pair?:Pair):Artwork|undefined {
  if(!pair)return
  const from=frame(pair.source),to=frame(pair.target,false)
  return from && to ? {target:pair.target,from,to} : undefined
}

// Match the visible photograph independently of the surrounding controls.
// The inverse parent transform is applied in the destination's local space.
function picture({from,to}:Artwork,end:Box,{t,x,y,sx,sy}:ReturnType<typeof outline>) {
  const p=glide(t/.805)
  const dx=(mix(from.x,to.x,p)-x)/sx-(to.x-end.x)
  const dy=(mix(from.y,to.y,p)-y)/sy-(to.y-end.y)
  const scale=mix(from.w,to.w,p)/to.w/sx+' '+mix(from.h,to.h,p)/to.h/sy
  return {translate:dx+'px '+dy+'px',scale}
}

// The compositor interpolates *between* our sampled keyframes. Re-evaluating
// the analytic curve at currentTime misses the displayed corner and opacity,
// especially early in a large expansion. Capture only the properties we own.
function handoff(panel:HTMLElement,track:Track) {
  const first=new Map<Element,Keyframe>()
  const {transform,opacity,borderRadius}=getComputedStyle(panel)
  first.set(panel,{transform,opacity,borderRadius,transformOrigin:'0 0'})
  for(const a of track.content){
    const el=(a.effect as KeyframeEffect).target
    if(!el)continue
    const {scale,translate,opacity}=getComputedStyle(el)
    first.set(el,track.art?.target===el ? {scale,translate} : {scale,opacity})
  }
  track.clock.cancel()
  for(const a of track.content)a.cancel()
  return first
}

// A list can change height or its trigger can scroll while the panel is in
// flight. Distribute that discrepancy over the remaining path, with zero
// additional velocity at either end. The landing is the live anchor.
function path(source:Box,end:Box,a:number,b:number,small:boolean,count:number,live?:Box) {
  const ideal=outline(source,end,a,small)
  const delta=live && {x:live.x-ideal.x,y:live.y-ideal.y,w:live.w-ideal.w,h:live.h-ideal.h}
  return Array.from({length:count+1},(_,i)=>outline(source,end,mix(a,b,i/count),small,delta,1-ramp(i/count)))
}

function link(panel:HTMLElement,source:Box,end:Box,a:number,b:number,small:boolean,art?:Artwork,first?:Map<Element,Keyframe>,live?:Box) {
  const distance=Math.hypot(source.x-end.x,source.y-end.y)
  const size=Math.hypot(source.w-end.w,source.h-end.h)
  const coarse=matchMedia('(pointer:coarse)').matches
  const whole=small ? (b?196:154) : (b?268:208)+(coarse?46:0)+Math.min(112,4.2*Math.sqrt(distance+size*.55))
  const duration=Math.max(32,whole*Math.abs(b-a))
  const settings={duration,fill:'both' as const,easing:'linear'}
  const count=Math.max(12,Math.ceil(duration/8))
  const frames=path(source,end,a,b,small,count,live)
  const children=[...panel.children].filter(el=>!el.matches('canvas,[hidden],style,script,[data-setting-glass]'))
  if(art)panel.setAttribute('data-vq-photo-flight','')
  // An identical photo must cover its thumbnail before it starts to
  // travel. A late dissolve would briefly show two sets of edges.
  function play(el:Element,keys:Keyframe[]) {
    const start=first?.get(el)
    const animation=el.animate(start ? [start,...keys.slice(1)] : keys,settings)
    animation.id=el===panel?'vq-morph':'vq-morph-content'
    return animation
  }
  const clock=play(panel,frames.map(f=>art?{...f.shell,opacity:ramp(f.t/.092)}:f.shell))
  const text=frames.map(f=>f.ink), image=frames.map(f=>f.art)
  const preview=frames.map(f=>({scale:f.ink.scale,opacity:ramp((f.t-.108)/.295)}))
  const content=children.slice(0,24).map(el=>{
    const visual=el.matches('picture,.vq-sf-preview,[data-viewport],.var-preview,.vq-sf-example,[data-example],#lab-hero,img')
    const keys=art?.target===el ? frames.map(f=>picture(art,end,f)) :
      el.matches('[data-example]') ? preview : visual ? image : text
    return play(el,keys)
  })
  tracks.set(panel,{source,end,a,b,clock,art,content})
  const dispose=()=>{
    for (const child of content) child.cancel()
    if(tracks.get(panel)?.clock!==clock)return
    tracks.delete(panel)
    if(art)panel.removeAttribute('data-vq-photo-flight')
  }
  void clock.finished.then(dispose,dispose)
  return clock
}

/** Called only by travel(). An interruption samples the last timeline
 * instead of taking the transformed bounds for the new resting geometry. */
export function shapeFlight(panel:HTMLElement,incoming:boolean,small:boolean,previous?:Animation) {
  const target=anchors.get(panel)
  if(!target) return
  const current=tracks.get(panel)
  const stop=Number(incoming)
  if(current && current.clock===previous) {
    const {source,end,a,b,clock}=current
    const p=clock.effect?.getComputedTiming().progress??1
    const start=mix(a,b,p)
    const live=frame(panel,false)
    const first=handoff(panel,current)
    const from=frame(target.node)??source
    const rest=frame(panel,false)??end
    return link(panel,from,rest,start,stop,small,artwork(target.pair)??current.art,first,live)
  }
  if(previous) return
  const origin=target.node
  const box=origin.isConnected ? frame(origin,false) : undefined
  const source=incoming ? target.frame ?? frame(origin) : box ? frame(origin) : target.frame
  const end=frame(panel,false)
  if(!source||!end) return
  target.frame=source
  return link(panel,source,end,1-stop,stop,small,artwork(target.pair))
}

// Keep the partial mask when an item has entered the layout but has not
// finished appearing. Only a running appearance can own a mask.
function layoutFrame(el:Element,running:Set<Animation>) {
  const box=frame(el)
  if(!box)return
  const pending=running.size && el.getAnimations().some(a=>a.id==='vq-appear' && running.has(a))
  const style=pending ? getComputedStyle(el) : undefined
  return { ...box,mask:style && {opacity:style.opacity,clipPath:style.clipPath} }
}

// Collect layout on each side of a synchronous change. Bounded to visible
// elements. The application owns removal and focus, including keyboard input.
export function flipGroup(root:HTMLElement,signal:AbortSignal) {
  const running=new Set<Animation>()
  const stop=()=>{for(const a of running)a.cancel(); running.clear()}
  signal.addEventListener('abort',stop,{once:true})
  function measure(items:()=>Element[]) {
    const data=new Map<Element,NonNullable<ReturnType<typeof layoutFrame>>>()
    for (const item of items()){
      if (!item.isConnected) continue
      const rect=layoutFrame(item,running)
      if(rect) data.set(item,rect)
      if(data.size>=32) break
    }
    return data
  }
  return (items:()=>Element[],change:()=>void)=>{
    if(signal.aborted || !root.isConnected || !root.animate || !motionAllowed()) { stop(); return change() }
    const before=measure(items)
    stop()
    change()
    if(signal.aborted||!motionAllowed()) return
    const after=measure(items)
    for(const [el,rect] of after) {
      const start=before.get(el)
      const dx=start?start.x-rect.x:0,dy=start?start.y-rect.y:0
      const dist=Math.hypot(dx,dy)
      const width=start?start.w/rect.w:1,height=start?start.h/rect.h:1
      if(start && !start.mask && dist<.4 && Math.abs(width-1)+Math.abs(height-1)<.005) continue
      const scale=(v:number)=>Math.max(.86,Math.min(1.14,v))
      const from=start?{translate:dx+'px '+dy+'px',scale:scale(width)+' '+scale(height),...start.mask}:
        {clipPath:'inset(22% 13% round '+Math.min(rect.w,rect.h)*.31+'px)',opacity:0,scale:'.95 .91'}
      const reveal=!start || start.mask
      const to=reveal ? {clipPath:'inset(0% 0% round '+rect.r+'px)',opacity:getComputedStyle(el).opacity,scale:'1 1',translate:'0px 0px'}:
        {translate:'0px 0px',scale:'1 1'}
      const a=el.animate([from,to],{duration:start?Math.min(354,161+10*Math.sqrt(dist)):227,
        easing:start?seatCurve:revealCurve})
      a.id=reveal?'vq-appear':'vq-move'
      watchMotion(a)
      running.add(a)
      const done=()=>running.delete(a)
      void a.finished.then(done,done)
    }
  }
}
