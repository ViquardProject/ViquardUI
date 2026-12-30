import { surfaceLandscape } from '../../packages/components/surfaces.js'

// Local vector artwork keeps the samples self-contained when saved as a single page.
function scene(paths:string) {
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 358">'+paths+'</svg>'
  return 'data:image/svg+xml;charset=utf-8,'+encodeURIComponent(svg)
}

const line='M90 153Q126 159 161 135T225 96T309 81T402 110T508 83'
export const pathMap=scene(`
  <defs><pattern id="blocks" width="108" height="77" patternUnits="userSpaceOnUse" patternTransform="rotate(-14)">
    <path fill="#f8f7ec" d="M0 0h108v77H0z"/><path fill="#dfe1d9" d="M3 3h57v30H3zm62 0h39v30H65zM3 39h38v34H3zm43 0h58v34H46z"/>
  </pattern></defs>
  <path fill="url(#blocks)" d="M0 0h640v358H0z"/>
  <path fill="#b5dba8" d="M0 49L142 12l20 83-38 43-113 31zM393 0l-15 37 28 55 94-6 62-86z"/>
  <path fill="#8bd6ed" stroke="#91c7d3" stroke-width="8" d="M-20 304C60 184 127 277 229 193S396 252 495 161Q541 127 696 73v300H-20z"/>
  <g fill="none" stroke-linecap="round"><path stroke="#fff" stroke-width="19" d="${line}"/><path stroke="#3186ff" stroke-width="12" d="${line}"/></g>
  <g stroke="#2f76ec" fill="white" stroke-width="6">
    ${[[90,153],[161,135],[225,96],[309,81],[402,110],[508,83]].map(([x,y])=>`<circle cx="${x}" cy="${y}" r="8"/>`).join('')}
  </g>
  <circle fill="#127aff" opacity=".23" cx="508" cy="83" r="45"/><circle fill="#1477fa" stroke="white" stroke-width="6" cx="508" cy="83" r="17"/>`)

export const coast=scene(`
  <defs><linearGradient id="sea" x1="0" x2="1" y2=".3"><stop stop-color="#19899b"/><stop offset=".72" stop-color="#33c9c8"/><stop offset="1" stop-color="#b9ece5"/></linearGradient></defs>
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

// Seen from above, the meeting place sits at the head of a timber jetty.
export const pier=scene(`
  <defs>
    <linearGradient id="lagoon" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#8bd5bc"/><stop offset=".55" stop-color="#148e98"/><stop offset="1" stop-color="#124563"/></linearGradient>
    <pattern id="planks" width="8" height="12" patternUnits="userSpaceOnUse"><path fill="#b87847" d="M0 0h8v12H0z"/><path fill="#f3bc81" d="M0 0h8v10H0z"/></pattern>
    <g id="hull"><path fill="#123850" opacity=".38" d="M-17 39Q-29-18 0-60Q30-18 17 39Z"/><path fill="#fffcdf" d="M-15 47Q-22-9 5-52Q31-9 24 47Z"/><path fill="#f07f4e" d="M-8 38Q-14 2 5-36Q23 2 17 38Z"/><path stroke="#ffefcc" stroke-width="6" d="M-9 9h27M-9 29h27"/></g>
  </defs>
  <path fill="url(#lagoon)" d="M0 0h640v358H0z"/>
  <path fill="none" stroke="#bdfff4" opacity=".34" stroke-width="3" d="M0 0q55 35 112 6t112 6m144 70q55 35 112 6t112 6m-165 91q31 15 60 3t60 3M0 200q55 35 112 6t112 6m230 98q35-15 79 0t77-4"/>
  <g transform="translate(293 95) rotate(22)">
    <path fill="#093b4a" opacity=".44" d="M-164 10h280v60H0v280h-56V70h-108Z"/>
    <path fill="url(#planks)" d="M-138 0h276v48H26v304h-52V48h-112Z"/>
    <path fill="none" stroke="#755538" stroke-dasharray="1 45" stroke-linecap="round" stroke-width="10" d="M-138 0h277m-277 48h277M-27 86v266m54-266V86"/>
    <path fill="none" stroke="#fffdde" stroke-width="2" d="M-119 48l-12 61m54-61-54 61m223-61-2 55m37-55-37 55"/>
    <use href="#hull" transform="translate(-148 150) rotate(16)"/><use href="#hull" transform="translate(92 141) rotate(-8)"/>
  </g>`)

export const beacon=scene(`
  <defs><linearGradient id="mist" x2="0" y2="1"><stop stop-color="#647bad"/><stop offset=".48" stop-color="#ffcba6"/><stop offset=".54" stop-color="#ffe5bd"/><stop offset="1" stop-color="#688db7"/></linearGradient></defs>
  <path fill="url(#mist)" d="M0 0h640v358H0z"/>
  <circle fill="#ffefc8" cx="437" cy="125" r="44"/>
  <path fill="#ffe9ca" opacity=".7" d="M289 116q19-9 70-6t65 6zm105 34q42-8 92-5t81 5z"/>
  <path fill="#957d93" d="M0 82l81 36 22-7 122 44 57 3 74 21-356 11zM640 108l-81 27-36 26-66 11-15 9h198z"/>
  <path stroke="#fff1cd" stroke-width="5" opacity=".69" d="M394 186h81m-67 8h36m-60 9h54m18 0h25m-64 9h47m-61 10h29m19 12h35m-64 11h43m-87 8h35"/>
  <path fill="#445673" d="M0 141l61 30 75-24 97-11 19 21 62 36-39 19 49 21-118 44L0 239z"/>
  <path fill="#263a5c" d="M0 81l44 55 40 5 28 45 69-22 49 16-10 53 78 36 59 89H0z"/>
  <path fill="#ffefd4" d="M162 147l13-80h28l12 75zM205 113h42v31h-42z"/>
  <path fill="#db7053" d="M160 66l29-18 30 18zm10 38 3-18h32l3 18zm30 13 27-19 27 19z"/>
  <path stroke="#2a4055" stroke-width="5" d="M166 70h46m-39-5v16m31-16v16M187 118v10m38-7v19"/>
  <path fill="none" stroke="#243b58" stroke-width="3" d="M297 66q12-4 20 7 5-10 16-10m-58 28q11-3 17 3 3-7 12-8"/>`)

export const estuary=scene(`
  <defs><linearGradient id="dusk" x2="0" y2="1"><stop stop-color="#a35176"/><stop offset=".5" stop-color="#ff9969"/><stop offset="1" stop-color="#ffc77a"/></linearGradient></defs>
  <path fill="url(#dusk)" d="M0 0h640v358H0z"/>
  <circle fill="#ffedac" cx="218" cy="133" r="61"/>
  <path fill="#e8826b" d="M0 127q86 4 153-4l121-10-39 12-123 19L0 155zM149 153l287-14-118 14zm222-73L640 26v17z"/>
  <path fill="#a94c5d" d="M0 140q125 48 290 37l96-21 47 7 102-37 105 6v62H0z"/>
  <path fill="#582e55" d="M0 161l76 16 32 17 85 12-193 10zm640-25-89 29-70-1-78 40 237 14z"/>
  <path stroke="#fff0c3" stroke-width="5" d="M172 201h116m-74 8h38m-82 12h48m14 0h40m-75 8h58"/>
  <path fill="#302644" d="M0 213Q179 278 308 251T640 201v157H0z"/>
  <path fill="#302644" d="M272 83q29-3 60 18 23-26 63-28-26 10-39 27l-20 10 8 17-18-12-24-8zm111 28q19-4 35 9 21-16 41-15l-38 25zm-30-70q15-3 29 9 10-12 31-17l-30 25z"/>
  <path fill="none" stroke="#302644" stroke-width="6" d="M549 270q-7-56-40-115m54 114q-1-88 48-169m-29 142q6-32 53-75m-45 62-32-118M61 235q3-75-35-109m55 104q1-45 40-73"/>`)

export const nightPort=scene(`
  <defs><linearGradient id="evening" x2="0" y2="1"><stop stop-color="#172b5e"/><stop offset=".51" stop-color="#6f98bd"/><stop offset="1" stop-color="#2b4873"/></linearGradient></defs>
  <path fill="url(#evening)" d="M0 0h640v358H0z"/>
  <path fill="#ffedb2" d="M411 47a40 40 0 1 0 43 53 43 43 0 0 1-43-53"/>
  <path fill="#324879" d="M0 151l95-16 71 17 73-34 74 44 74-6 71-35 17 2 73-36 92-5v109H0z"/>
  <path fill="#15284f" d="M0 42L43 73l57 7 80 41 38 2 67 35 63 19 16 25-364 32zm640 50-86 51-55 21-33 25h174z"/>
  <path fill="#fac46d" d="M0 145h26v7H0zm44-21h17v10H44zm71 30h20v7h-20zm43-11h9v5h-9zm40 23h14v8h-14zm-5 14h30v4h-30zm62 4h9v5h-9zm29 6h12v7h-12zm19 1h14v6h-14zm278-36h20v6h-20zm31-6h7v6h-7zm-69 21h12v5h-12z"/>
  <path stroke="#ffdc8c" stroke-width="4" opacity=".6" d="M36 241h46m55-10h51m-46 10h23m37-16h47m-48 15h19m-38 18h28m70-48h16m-24 6h35m-18 10h33m-51 8h20m288-35h35"/>
  <path fill="#132543" d="M0 266l156-14 39 8-30 15L0 283zm0 61 178-17 138 48H0z"/>
  <path stroke="#132543" stroke-width="7" d="M35 239v63m87-72v66m42-59v51"/>
  <path fill="none" stroke="#243657" stroke-width="3" d="M121 238q21 24 42 0m-131 5q49 36 88-10"/>
  <path stroke="#c1f1ff" stroke-width="3" d="M97 48h3m123 42h3m264-48h3m61 15h4M321 44h4m-31 65h3m60-28h2"/>`)

// Rigging and seams remain vector paths when zoomed in the viewer.
export const sail=scene(`
  <defs>
    <linearGradient id="sky" x2="0" y2="1"><stop stop-color="#5babc8"/><stop offset="1" stop-color="#f1f1d7"/></linearGradient>
    <linearGradient id="ocean" x2=".25" y2="1"><stop stop-color="#4597a3"/><stop offset="1" stop-color="#104566"/></linearGradient>
    <linearGradient id="canvas" x1="0" y1="1" x2="1" y2="0"><stop stop-color="#d2dcda"/><stop offset=".58" stop-color="#fff9e3"/><stop offset="1" stop-color="#ffefbc"/></linearGradient>
  </defs>
  <path fill="url(#sky)" d="M0 0h640v227H0z"/>
  <path fill="#e7f3ed" d="M0 74l83-4q16-11 44-1 39-6 66 5zm350 32 46-6q21-19 66-6 20-4 46-2l132 15z"/>
  <path fill="#8ab0b8" d="M0 159l78-43 42 9 61 29 49-2 64 29 61-11 27 5 86-30 70 22 44-12 58-25v102H0z"/>
  <path fill="#547e92" d="M0 114l45 23 40 5 39 22 58 6 95 42H0zm640-1-54 20-54 49-37-4-62 20-29 12h236z"/>
  <path fill="url(#ocean)" d="M0 205h640v153H0z"/>
  <path fill="#264f6a" d="M0 153l55 19 34-4 48 14 19 18 30 12-186 8zm640 25-68 6-53 29 121 5z"/>
  <path fill="none" stroke="#bcefe0" stroke-width="1.6" opacity=".7" d="M0 247h96m-21 8h122m-42-12h32m-58 8h17m251-26h119m-5 8h67m-134 8h18m-91 11h37m-410 54h82m-60 18h145m45 7h111m-158-8h62m87-9h67"/>
  <path fill="#f7f2db" d="M314 64Q283 156 194 212L314 224zM327 79V218l101 7Q371 151 327 79"/>
  <path fill="url(#canvas)" d="M314 64Q285 155 198 209L314 216zm13 15v132l94 7Q366 142 327 79"/>
  <path fill="none" stroke="#a69987" stroke-width=".9" opacity=".8" d="M289 122l25 1m-43 27 43 3m-66 24 66 4m-91 18 91 5m13-63 38 1m-38 31 59 1m-59 22 77 5M305 89l-25 122m58-109 22 112"/>
  <path fill="none" stroke="#213d4e" stroke-width="1.4" d="M319 49l-145 186m145-184 120 192M320 53v188M193 217l128 12"/>
  <path fill="#c24b2f" d="M320 46l-53 10 53 3zM300 135h10v8h-10z"/>
  <path fill="#e8ecdd" d="M156 224q138 21 292 11l-20 26H203z"/>
  <path fill="#132e42" d="M166 236q144 19 277 6l-15 19H208zM264 235l14-9h78l22 11z"/>
  <path fill="#e8bf81" d="M287 228h15v4h-15zm21 0h16v4h-16zm22 0h19v4h-19z"/>
  <path fill="#133c55" opacity=".66" d="M184 262h257l-94 5 55 4-205 1 35-5zm69 16h137l-35 5h-65z"/>
  <path fill="none" stroke="#d1e8db" stroke-width="3" d="M122 262h63m-50 10h34m240-7h72m-51 10h83M185 292h156m-46 11h78"/>
  <path fill="none" stroke="#243e4f" stroke-width="2" d="M429 43q10-2 19 7 4-9 17-10m11 18q10-4 19 4 4-8 15-10m-106 17q9 0 14 5 4-7 15-9"/>`)

// A data URI alone isn't evidence that an image belongs to the gallery.
const allowed = new Set([coast, folds, pathMap, pier, beacon, estuary, nightPort, sail, ...[0,1,2].map(surfaceLandscape)])
export function approvedArt(img: HTMLImageElement) {
  return allowed.has(img.currentSrc || img.src)
}
