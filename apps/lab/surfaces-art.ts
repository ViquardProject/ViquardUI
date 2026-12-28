import { surfaceLandscape } from '../../packages/components/surfaces.js'

// Local vector artwork keeps the samples self-contained when saved as a single page.
function scene(paths:string) {
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 358">'+paths+'</svg>'
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
}

const line='M62 228Q91 199 136 193T212 147T301 113T392 134T508 93'
export const pathMap=scene(`
  <defs><pattern id="blocks" width="108" height="77" patternUnits="userSpaceOnUse" patternTransform="rotate(-14)">
    <path fill="#f8f7ec" d="M0 0h108v77H0z"/><path fill="#dfe1d9" d="M3 3h57v30H3zm62 0h39v30H65zM3 39h38v34H3zm43 0h58v34H46z"/>
  </pattern></defs>
  <path fill="url(#blocks)" d="M0 0h640v358H0z"/>
  <path fill="#b5dba8" d="M0 49L142 12l20 83-38 43-113 31zM393 0l-15 37 28 55 94-6 62-86z"/>
  <path fill="#8bd6ed" stroke="#91c7d3" stroke-width="8" d="M-20 304C60 184 127 277 229 193S396 252 495 161Q541 127 696 73v300H-20z"/>
  <g fill="none" stroke-linecap="round"><path stroke="#fff" stroke-width="19" d="${line}"/><path stroke="#3186ff" stroke-width="12" d="${line}"/></g>
  <g stroke="#2f76ec" fill="white" stroke-width="6">
    ${[[62,228],[136,193],[212,147],[301,113],[392,134],[508,93]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="8"/>`).join('')}
  </g>
  <circle fill="#127aff" opacity=".23" cx="508" cy="93" r="45"/><circle fill="#1477fa" stroke="white" stroke-width="6" cx="508" cy="93" r="17"/>`)

export const coast=scene(`
  <defs><linearGradient id="sea" x1="0" x2="1" y2=".3"><stop stop-color="#146782"/><stop offset=".72" stop-color="#33c9c8"/><stop offset="1" stop-color="#b9ece5"/></linearGradient></defs>
  <path fill="#f4d4a8" d="M0 0h640v358H0z"/>
  <path fill="url(#sea)" stroke="#fff5d3" stroke-width="13" d="M-12-14H531Q495 70 395 79C231 101 327 258 158 276Q85 290 54 390H-12z"/>
  <path stroke="white" opacity=".64" fill="none" stroke-width="4" d="M483 -10Q469 54 381 62C232 77 270 241 151 250Q65 267 36 339"/>
  <g transform="translate(181 122) rotate(30)">
    <path fill="none" stroke="#fff" stroke-width="3" opacity=".4" d="M2 25L-19 105m28-80l22 80"/>
    <path fill="white" d="M0 28Q-6 9 6 0Q17 12 12 28z"/>
  </g>`)

export const folds=scene(`
  <defs>
    <linearGradient id="a" x2=".2" y2=".9"><stop stop-color="#fff1b7"/><stop offset=".6" stop-color="#fe9977"/><stop offset="1" stop-color="#a42870"/></linearGradient>
    <linearGradient id="b" x2=".1" y2="1"><stop stop-color="#fcb8de"/><stop offset=".6" stop-color="#a573fb"/><stop offset="1" stop-color="#24136f"/></linearGradient>
    <linearGradient id="c" x2=".3" y2="1"><stop stop-color="#fe99a4"/><stop offset=".45" stop-color="#ef4064"/><stop offset="1" stop-color="#66134f"/></linearGradient>
  </defs>
  <path fill="url(#a)" d="M0 0h640v358H0z"/>
  <path fill="url(#c)" d="M0 11C293 378 454-84 640 83V358H0z"/>
  <path fill="url(#b)" d="M0 230C108 40 421 368 640 31v327H0z"/>
  <path fill="url(#a)" d="M135 358C307 72 581 439 640 156v202z"/>`)

// A data URI alone isn't evidence that an image belongs to the gallery.
const allowed = new Set([coast, folds, pathMap, ...[0,1,2].map(surfaceLandscape)])
export function approvedArt(img: HTMLImageElement) {
  return allowed.has(img.currentSrc || img.src)
}
