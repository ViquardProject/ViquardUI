import { pictureLens, releaseLens } from './picture-lens.js'
import { facet } from './facet.js'
import { sampleGlass, transferTables } from '../../core/optics.js'
import { glassAllowed } from '../../dom/preferences.js'
import { paintedBounds, trackMaterial } from './live-rim.js'

export interface GlassPlane {
  canvas:HTMLCanvasElement
  bounds:DOMRect
}
export interface GlassSource {
  /** Optional nested element that paints the background and contains the controls. */
  viewport?:(host:HTMLElement)=>HTMLElement|undefined
  /** Immutable, same-origin image matching the host's background. */
  background:(host:HTMLElement)=>HTMLCanvasElement|undefined
  /** Hosts with their own artwork can paint even without a shared backdrop. */
  hasLocal?:(host:HTMLElement)=>boolean
  /** Optional local artwork in viewport coordinates, e.g. a slide. */
  local?:(surface:HTMLElement)=>GlassPlane|undefined
}

// The background is the same image that scenery() gives the card. Never
// copy DOM text or read fields, live media or the compositor into this cache.
const shells = /* @__PURE__ */ [
  '.vq-crystal','.vq-btn','.vq-chip','.vq-step','.vq-format','.vq-choice',
  '.vq-pages','.vq-notice','.vq-nav-search form > div','.vq-drop','.vq-toolgroup',
  '.vq-field','.vq-color','.vq-select','.vq-nav-rail:not(.vq-nav-dock)',
  '.vq-calendar-open','.vq-local-time','.vq-nav-file [aria-haspopup]','.vq-split > div','.vq-meter-track','.vq-data-strip',
  '.vq-nav-split [data-dock]','.vq-nav-folders .vq-nav-list','.vq-nav-route','.vq-nav-table','.vq-playing',
  '.vq-data-list','.vq-order','.vq-data-scroll'
].join(',')
const excluded = /* @__PURE__ */ [
  '.vc-compare','[hidden]','[popover]','[data-vq-pane]','dialog','[role=dialog]','.vq-float','.vq-choices',
  // Don't chase the changing height of a clipping edge with a new reflection.
  '.vq-nav-folders summary[aria-expanded] + .vq-nav-list',
  '.vq-calendar','.vq-union','.vq-nav-scroll *','.vq-nav-list *',
  '[aria-disabled=true]',':disabled'
].join(',')

interface Field {
  source:ImageData
  card: DOMRect
  crop:number
  zoom:number
}

function render(field:Field,b:DOMRect,radius:number,scale:number,dark:boolean,opacity:number) {
  const {source,card,crop,zoom} = field
  const {width:w,height:h} = b
  const canvas = document.createElement('canvas')
  const sw = canvas.width = Math.max(1,Math.floor(w*scale)), sh = canvas.height = Math.max(1,Math.floor(h*scale))
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const image = ctx.createImageData(sw,sh)
  const out = image.data
  const ox = b.left-card.left, oy = b.top-card.top
  const sx = source.width/(card.width*zoom), sy = source.height/card.height
  const offset = source.width*(zoom-1)*crop/zoom
  const tables = transferTables(), fine = document.documentElement.dataset.tier==='L2'
  // The facet is identically zero inside this rounded inset. Avoid the
  // centre integral, especially on wide panels and low-power devices.
  const band = Math.min(12,h*.24,w*.24)
  const r = Math.min(radius,w/2,h/2)
  for (let row=0;row<sh;row++) {
    const y = (row+.5)*h/sh
    const depth = Math.min(y,h-y)
    const side = depth<band ? sw : Math.ceil(sw*(depth<r ? r : band)/w)
    for (let col=0;col<sw;col++) {
      if (col===side && col<sw-side) col=sw-side
      const x = (col+.5)*w/sw
      const ray = facet(w,h,radius,x,y)
      if (!ray) continue
      const {nx,ny,bend,split,outside,reflection,mask,d} = ray
      const tx = ox+x-nx*bend, ty = oy+y-ny*bend
      if (tx<0 || tx>=card.width || ty<0 || ty>=card.height) continue
      const rx = ox+x+nx*outside, ry = oy+y+ny*outside
      const weight = reflection*Math.max(0,Math.min(1,rx,ry,card.width-rx,card.height-ry))
      const shift = fine ? split : 0
      const i = (row*sw+col)*4
      // Suppress the directional lamp only. Both scene samples continue
      // through the same Fresnel mix for light and dark palettes.
      const light = (dark ? 0 : Math.max(0,-nx*.48-ny*.87)**5*.6 + Math.max(0,nx*.7+ny*.71)**6*.36)
        *Math.max(0,1-Math.abs(d-.85)*.75) - .085*Math.max(0,1-Math.abs(d-2.4)*.7)
      sampleGlass(source,tables,out,i,offset+tx*sx-.5,ty*sy-.5,nx*shift*sx,ny*shift*sy,
        offset+rx*sx-.5,ry*sy-.5,weight,light)
      out[i+3]=Math.max(0,Math.min(1,d+.55))*mask*opacity
    }
  }
  ctx.putImageData(image,0,0)
  return 'url("'+canvas.toDataURL()+'")'
}

function field() {
  const cache=new WeakMap<HTMLCanvasElement,ImageData>()
  return (paper:HTMLCanvasElement|undefined) => {
    if (!paper || !glassAllowed()) return
    let pixels=cache.get(paper)
    if (!pixels) {
      if (!paper.width || !paper.height || paper.width*paper.height>1048576) return
      try { pixels=paper.getContext('2d')?.getImageData(0,0,paper.width,paper.height) }
      catch { return }
      if (pixels) cache.set(paper,pixels)
    }
    return pixels
  }
}

// Fixed overlays have no stable mapping to the card texture. Likewise a
// nested crystal sees its host, never a second copy of the same wallpaper.
function detached(el:HTMLElement,card:HTMLElement) {
  for(let node:HTMLElement|null=el;node && node!==card;node=node.parentElement) {
    if (getComputedStyle(node).position==='fixed') return true
  }
  return false
}

interface Ray { source:ImageData, key:string }
type Layers = Map<HTMLElement,Ray>

function surfaces(card: HTMLElement,bounds: DOMRect,crop: number) {
  const entries = []
  const density = document.documentElement.dataset.tier==='L2' ? 1.25 : .88
  for (const el of card.querySelectorAll<HTMLElement>(shells)) {
    if (el.closest(excluded) || el.parentElement?.closest(shells)) continue
    const b = paintedBounds(el,el.getBoundingClientRect())
    if (b.width<12 || b.height<4 || b.left>=bounds.right || b.right<=bounds.left ||
        b.top>=bounds.bottom || b.bottom<=bounds.top) continue
    const css = getComputedStyle(el)
    if (css.visibility!=='visible' || css.position==='fixed' || (el.matches('.vq-crystal') && detached(el,card))) continue
    const radius = css.borderTopLeftRadius.endsWith('%') ? Math.min(b.width,b.height)/2 :
      parseFloat(css.borderTopLeftRadius)||Math.min(b.height*.5,16)
    const scale = Math.min(density,Math.sqrt(42000/(b.width*b.height)))
    const key = [b.left-bounds.left,b.top-bounds.top,b.width,b.height,bounds.width,bounds.height,
      radius,crop,scale].map(v=>v.toFixed(2)).join('/')
    entries.push({el,b,radius,scale,key})
  }
  return entries
}

function project(card:HTMLElement,source:ImageData|undefined,layers:Layers,art:GlassSource,read:ReturnType<typeof field>) {
  const bounds = card.getBoundingClientRect()
  const left=card.clientLeft, top=card.clientTop
  const area = new DOMRect(bounds.left+left,bounds.top+top,bounds.width-2*left,bounds.height-2*top)
  const css=getComputedStyle(card)
  const zoom=css.backgroundSize.split(' ')[0]?.endsWith('%') ? parseFloat(css.backgroundSize)/100 : 1
  const field = source && { source,card:area,zoom:zoom||1,
    crop:parseFloat(css.backgroundPositionX)/100 || 0 }
  const dark=document.documentElement.dataset.theme==='dark'
  const stale = new Set(layers.keys())
  const nested = !card.classList.contains('vq-glass-host')
  const entries = area.width>0 && area.height>0 ? surfaces(card,area,field?.crop ?? 0) : []
  for (const entry of entries) {
    const {el,b,radius,scale}=entry
    const local=art.local?.(el)
    const data=local && read(local.canvas)
    const plane=local && data ? { source:data,card:local.bounds,crop:0,zoom:1 } : field
    if(!plane)continue
    const box=plane.card
    // Protect the contrast of an accent button over the shared artwork.
    const opacity = nested && !local && el.matches('[data-glass=accent],.vq-primary') ? 58 : 216
    const key=entry.key+'/'+[dark,opacity,document.documentElement.dataset.tier,plane.zoom,box.width,box.height,box.x-b.x,box.y-b.y].join('/')
    stale.delete(el)
    const previous=layers.get(el)
    if (previous?.key===key && previous.source===plane.source) continue
    const image = data ? pictureLens(el,b,radius,box,data,dark) : render(plane,b,radius,scale,dark,opacity)
    if (image) {
      el.toggleAttribute('data-vq-lens',!!data)
      el.style.setProperty('--vq-ray-image',image)
      layers.set(el,{source:plane.source,key})
    }
  }
  for (const n of stale) {
    releaseLens(n)
    layers.delete(n)
  }
}

// Final invalidation covers keyboard edits and content changes with no
// motion. The frame clock handles intermediate geometry separately.
function invalidate(signal:AbortSignal,update:(el:HTMLElement)=>void) {
  const reset = (e:Event) => {
    if (!(e.target instanceof Element)) return
    if (e.type==='pointerup' && !e.target.closest('.vq-split,.vq-table .vq-divider')) return
    if (e.type==='keyup' && !e.target.matches('.vq-divider')) return
    if (e.type==='transitionend' && !e.target.matches('[data-dock],.vq-nav-list,.vq-split,.vc-work nav')) return
    const card = e.target.closest<HTMLElement>('.vq-glass-host')
    if (card) update(card)
  }
  for (const type of ['click','change','pointerup','toggle','keyup','transitionend','vq-surface-change','vq-surface-settled','vq-collection']) {
    document.addEventListener(type,reset,{signal,passive:true,capture:true})
  }
}

function observeTheme(signal:AbortSignal,reset:()=>void,discard:()=>void) {
  const changes=new MutationObserver(events=>{
    // The next projection is queued over several idle periods. Discard
    // bright daytime edges immediately when switching palettes.
    if (events.some(e=>e.attributeName==='data-theme')) discard()
    reset()
  })
  changes.observe(document.documentElement,{
    attributeFilter:['data-scenery','data-tier','data-theme','data-contrast','data-solid','data-motion']
  })
  document.addEventListener('visibilitychange',reset,{signal})
  signal.addEventListener('abort',()=>changes.disconnect(),{once:true})
}

function observeCards(root:HTMLElement,signal:AbortSignal,shown:Set<HTMLElement>,update:(el:HTMLElement)=>void) {
  const io = new IntersectionObserver(entries=>{
    for(const {target,isIntersecting} of entries){
      const el=target as HTMLElement
      if(isIntersecting) shown.add(el)
      else shown.delete(el)
      update(el)
    }
  })
  const resize = window.ResizeObserver ? new ResizeObserver(entries=>{
    for(const e of entries) if(shown.has(e.target as HTMLElement)) update(e.target as HTMLElement)
  }) : null
  const watch=(el:HTMLElement)=>{io.observe(el);resize?.observe(el)}
  if(root.matches('.vq-glass-host')) watch(root)
  root.querySelectorAll<HTMLElement>('.vq-glass-host').forEach(watch)
  signal.addEventListener('abort',()=>{resize?.disconnect();io.disconnect()},{once:true})
}

// Initial projection runs at idle. A moving pane gets a live registration
// until its geometry settles. Unchanged siblings reuse their exact pixels.
export function bindGlassBackdrop(root:HTMLElement,signal:AbortSignal,art:GlassSource) {
  if (signal.aborted || !window.IntersectionObserver) return
  const read = field(), shown = new Set<HTMLElement>(), queue = new Set<HTMLElement>()
  const maps = new WeakMap<HTMLElement,Layers>()
  let frame=0, since=0
  const idle = typeof window.requestIdleCallback==='function'
  function schedule() {
    if (frame || !queue.size) return
    if (!since) since = performance.now()
    frame = idle ? window.requestIdleCallback(flush,{timeout:130}) : window.setTimeout(flush,42)
  }
  const clear = (el:HTMLElement) => {
    maps.get(el)?.forEach((_,n)=>releaseLens(n))
    maps.delete(el)
  }
  function flush(deadline?: IdleDeadline) {
    frame=0
    if (deadline && !deadline.didTimeout && deadline.timeRemaining()<5 && performance.now()-since<120) return schedule()
    since=0
    const card=queue.values().next().value
    if (!card) return
    draw(card)
    schedule()
  }
  const viewport = (card:HTMLElement) => art.viewport?.(card) ?? card
  function draw(card:HTMLElement) {
    queue.delete(card)
    const host=viewport(card)
    const source=read(art.background(host))
    if (shown.has(card) && (source || glassAllowed() && art.hasLocal?.(host))) {
      const layers = maps.get(card) ?? new Map<HTMLElement,Ray>()
      project(host,source,layers,art,read)
      maps.set(card,layers)
    }
  }
  const update = (el:HTMLElement) => {
    const host=viewport(el)
    if (!shown.has(el) || !glassAllowed() || (!art.hasLocal?.(host) && !read(art.background(host)))) {
      clear(el);queue.delete(el);return
    }
    queue.add(el)
    schedule()
  }
  trackMaterial(root,signal,shown,draw)
  observeCards(root,signal,shown,update)
  observeTheme(signal,()=>shown.forEach(update),()=>shown.forEach(clear))
  invalidate(signal,update)
  signal.addEventListener('abort',()=>{
    if (idle) window.cancelIdleCallback(frame)
    else window.clearTimeout(frame)
    shown.forEach(clear)
  },{once:true})
}
