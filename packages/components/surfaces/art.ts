import { escape } from '../../core/markup.js'
import type { SurfaceItem } from './model.js'

const colors = [
  ['#4075bb','#ffcda1','#fff6d2','#7e91bb','#406792','#12365d','#5c9bb5'],
  ['#156995','#a9eadf','#ffedb8','#6996aa','#396e81','#143b4a','#42ada7'],
  ['#51377d','#f49790','#ffc572','#925489','#522d71','#282556','#8c67ac']
]

// Isolate the paint servers in the image so many instances can coexist.
function landscape(palette: number) {
  const [sky,horizon,sun,far,mid,near,water] = colors[palette % 3]!
  const x = [470,204,384][palette % 3]!
  const y = [108,84,141][palette % 3]!
  const glints = Array.from({length:32}, (_,i) => {
    const left = x - 32 + 64 * Math.sin(i*13.1)
    return `M${left.toFixed(0)} ${181+i*5}h${8 + i%7*6}`
  }).join(' ')
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 358">
  <defs>
    <linearGradient id="dawn" x2="0" y2="1"><stop stop-color="${sky}"/><stop offset="1" stop-color="${horizon}"/></linearGradient>
    <linearGradient id="bay" x2="0" y2="1"><stop stop-color="${horizon}"/><stop offset=".3" stop-color="${water}"/><stop offset="1" stop-color="${near}"/></linearGradient>
    <radialGradient id="light"><stop stop-color="${sun}" stop-opacity=".82"/><stop offset="1" stop-color="${sun}" stop-opacity="0"/></radialGradient>
  </defs>
  <path fill="url(#dawn)" d="M0 0h640v190H0z"/>
  <circle fill="url(#light)" cx="${x}" cy="${y}" r="125"/><circle fill="${sun}" cx="${x}" cy="${y}" r="28"/>
  <path fill="#fff" opacity=".27" d="M35 58q20-4 41-4t50 1q15-7 51 3zm310-12q40-7 82 0zm94 89q48-5 86 0z"/>
  <path fill="${far}" d="M0 129l69 3 36-36 62 38 31-7 69 20 89-18 32-2 20 16 57 12 29-11 20-15 39-14 24 11 63-28v100H0z"/>
  <path fill="url(#bay)" d="M0 176h640v182H0z"/>
  <path fill="${mid}" d="M0 36l44 16 38 46 39 9 72 34 55 9 49 25 38 8H0zM640 81l-71 37-53 27-29 8-42 26h195z"/>
  <path opacity=".48" stroke="${sun}" stroke-width="2" d="${glints}"/>
  <path fill="${near}" d="M0 104l73 30 50 37 56 18 38 21-105 15-112-19zm640 25-48 23-12 14-39 17-13 12 112 13z"/>
  <path fill="#fff9ed" d="M387 177v60h-32q22-21 32-60zm5 15v45h23z"/>
  <path fill="${near}" d="M348 240h73l-14 8h-49zM640 358v-87c-20-6-32-12-62-2s-79 21-95 22l-35 23-91 17-66 27z"/>
  <path stroke="${near}" d="M292 83q7-1 11 4 2-5 12-6m8-15q6-2 9 2 2-4 9-4m-80 33q7-2 11 4 3-6 11-5" stroke-width="2.4" fill="none"/>
  </svg>`
}

const scenes = new Map<number,string>()
export function surfaceLandscape(index: number) {
  const key = index % colors.length
  if (!scenes.has(key)) scenes.set(key, 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(landscape(key)))
  return scenes.get(key)!
}

export function art(item: SurfaceItem, index = 0) {
  const src = item.image ?? surfaceLandscape(index)
  return `<img class="vq-sf-art" alt="${escape(item.alt ?? '')}" draggable="false" src="${escape(src)}">`
}
