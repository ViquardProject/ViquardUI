import { bevel } from './bevel.js'
// The backdrop is supplied by the compositor. These maps hold ray directions
// and intensities only. No image of the page enters JS, even for a text field.
// Rounded-rectangle signed distance in CSS pixels. Straight walls share
// the same profile for every aspect ratio. The ends bend a shorter distance.
export function facet(w: number,h: number,radius: number,x: number,y: number,lift=1) {
  const r = Math.min(w/2,h/2,radius)
  const u = x-w/2, v = y-h/2
  const dx = Math.abs(u)-w/2+r, dy = Math.abs(v)-h/2+r
  const ax = Math.max(0,dx), ay = Math.max(0,dy)
  const len = Math.sqrt(ax*ax+ay*ay)
  const d = r-len-Math.min(0,Math.max(dx,dy))
  const band = Math.min(12,h*.24,w*.24)
  if (d >= band || d < -1) return
  const nx = Math.sign(u)*(len ? ax/len : Number(dx>=dy))
  const ny = Math.sign(v)*(len ? ay/len : Number(dx<dy))
  const t = Math.max(0,d/band)
  const ray = bevel(t)
  const rise = Math.max(0,Math.min(1,lift))
  const height = band*(2.7-.79*nx*nx*(1-t))*(.57+.43*rise)
  const bend = height*ray.inward
  const split = Math.min(.22,height*ray.split)
  // Intersect the returning ray with the backing plane. A finite angular
  // footprint bounds grazing samples before the ray points away from it.
  const outside = Math.min(18,d+ray.returning*band*(.7+.3*rise))
  const reflection = ray.weight*Math.min(1,Math.max(0,-ray.z*3))
  return {nx,ny,bend,split,outside,reflection,mask:1-t*t*t*(4-3*t),d}
}

// Only cache the two geometry maps, never the sampled scene or a DOM node.
const directions = new Map<string,string[]>()
function maps(width: number,height: number,radius: number,compact: boolean) {
  const density = compact ? Math.min(3,Math.max(2,devicePixelRatio)) : 1
  const key = [width,height,radius,density].join()
  const cached = directions.get(key)
  if (cached) return cached
  const canvas = document.createElement('canvas')
  const w = canvas.width = Math.ceil(width*density), h = canvas.height = Math.ceil(height*density)
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const tx = ctx.createImageData(w,h), rx = ctx.createImageData(w,h)
  for (let y=0,i=0;y<h;y++) for (let x=0;x<w;x++,i+=4) {
    const ray = facet(width,height,radius,(x+.5)/density,(y+.5)/density)
    const u = ray?.nx ?? 0, v = ray?.ny ?? 0
    // A thick panel can fold the scene back on itself. Limit the small
    // lens to a shallow, monotone shoulder so one icon stroke stays legible.
    const bend = ray?.bend ?? 0
    const shift = (compact ? bend/(1+bend/4.2) : bend)*255/40
    const bounce = (ray?.outside ?? 0)*(compact ? .56 : 1)*255/40
    tx.data[i] = 127.5-u*shift
    tx.data[i+1] = 127.5-v*shift
    tx.data[i+2] = (ray?.reflection ?? 0)*255
    rx.data[i] = 127.5+u*bounce
    rx.data[i+1] = 127.5+v*bounce
    if (compact) rx.data[i+2] = (ray?.mask ?? 0)*255
    tx.data[i+3] = rx.data[i+3] = 255
  }
  ctx.putImageData(tx,0,0)
  const front = canvas.toDataURL()
  ctx.putImageData(rx,0,0)
  const pair = [front,canvas.toDataURL()]
  if (pair[0]!.length + pair[1]!.length <= 32000 && !pair.includes('data:,')) {
    if (directions.size === 8) directions.delete(directions.keys().next().value!)
    directions.set(key,pair)
  }
  return pair
}

// Local SVG fallback for small unregistered controls. Derivative of the
// projected Snell slope is close to 1.2% of the deflection at this index.
// Keep alpha and the green channel on the reference path. Multiplying
// the normal (not adding a constant offset) leaves the flat centre intact.
function transmission(fine:boolean) {
  const sample = (scale:number,key:string) =>
    `<feDisplacementMap in="SourceGraphic" in2="normal" xChannelSelector="R" yChannelSelector="G" scale="${scale}" result="${key}"/>`
  if(!fine)return sample(40,'through')
  const pick=(input:string,row:number) => {
    const values=[0,1,2,3].map(i=>i===row||i===3 ? '0 '.repeat(i)+'1'+' 0'.repeat(4-i) : '0 0 0 0 0')
    return `<feColorMatrix in="${input}" type="matrix" values="${values.join(' ')}" result="ch${row}"/>`
  }
  return sample(39.52,'red')+sample(40,'green')+sample(40.48,'blue')+
    pick('red',0)+pick('green',1)+pick('blue',2)+
    `<feBlend in="ch0" in2="ch2" mode="screen" result="rb"/>
     <feBlend in="rb" in2="ch1" mode="screen" result="rgb"/>
     <feComposite in="rgb" in2="green" operator="in" result="through"/>`
}

const ns = 'http://www.w3.org/2000/svg'
let sequence = 0
export function backdropLens(node: HTMLElement,rect: DOMRect,profile?: 'dock') {
  if (!/Chrome\//.test(navigator.userAgent) || !CSS.supports('backdrop-filter','url(#local)')) return
  const {width:w,height:h} = rect
  const radius = getComputedStyle(node).borderTopLeftRadius
  const r = radius.endsWith('%') ? Math.min(w,h)*.5 : parseFloat(radius) || 10
  const pair = maps(w,h,r,profile==='dock')
  if (!pair) return
  const key = 'vq-facet-'+ ++sequence
  const svg = document.createElementNS(ns,'svg')
  svg.setAttribute('aria-hidden','true')
  svg.style.cssText = 'position:fixed;top:0;left:0;width:0;height:0;pointer-events:none'
  // SVG displacement samples integer pixels. Antialias just the curved
  // footprint using the unused blue channel. Keep the optical axis sharp.
  const boundary = profile==='dock' ? `<feGaussianBlur in="through" stdDeviation=".42" result="smooth"/>
    <feColorMatrix in="return" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="band"/>
    <feComposite in="smooth" in2="band" operator="in" result="rim"/>
    <feComposite in="rim" in2="through" operator="over" result="transmission"/>` : ''
  svg.innerHTML = `<defs><filter id="${key}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feImage href="${pair[0]}" x="0" y="0" width="${w}" height="${h}" result="normal" preserveAspectRatio="none"/>
    <feImage href="${pair[1]}" x="0" y="0" width="${w}" height="${h}" result="return" preserveAspectRatio="none"/>
    ${transmission(!profile && document.documentElement.dataset.tier==='L2' && !node.style.getPropertyValue('--vq-ray-image'))}
    <feDisplacementMap in="SourceGraphic" in2="return" xChannelSelector="R" yChannelSelector="G" scale="40" result="echo"/>
    <feColorMatrix in="normal" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 1 0 0" result="factor"/>
    <feComposite in="echo" in2="factor" operator="in" result="light"/>
    ${boundary}
    <feComposite in="light" in2="${boundary ? 'transmission' : 'through'}" operator="over"/>
  </filter></defs>`
  document.body.append(svg)
  node.style.setProperty('--vq-active-map','url(#'+key+')')
  return () => { svg.remove();node.style.removeProperty('--vq-active-map') }
}
