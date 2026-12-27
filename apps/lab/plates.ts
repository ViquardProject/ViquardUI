import { artwork } from './studio-parts.js'

// Resolution-independent, self-contained colour plates. Their aspect is set
// from the display at load and resize, never reconstructed from screen pixels.
export const plates = ['潮汐','海岸','落日','标尺'] as const

function tide() {
  // Each elliptical sweep uses its own local coordinates. The final stops
  // on the inside and outside of a crest make grazing rays easy to inspect.
  const layer = (id: string, transform: string, stops: string, opacity = 1) => {
    const gradient = stops.split(' ').map((stop,i,all) => {
      const [t,colour,alpha] = stop.split('/')
      return `<stop offset="${Number(t) === 100 && i < all.length-1 ? 99.84 : t}%" stop-color="#${colour}" stop-opacity="${alpha ?? 1}"/>`
    }).join('')
    return `<radialGradient id="${id}" cx="0" cy="0" r="1" gradientUnits="userSpaceOnUse"
      gradientTransform="${transform}">${gradient}</radialGradient>
      <rect width="1600" height="900" fill="url(#${id})" opacity="${opacity}"/>`
  }
  return [
    layer('sky','translate(780 10) scale(1010 800)',
      '0/768dff 42/3235d1 68/090e76 100/030733'),
    layer('left','translate(20 880) rotate(26) scale(590 1440)',
      '0/020f5c 54/073ec5 82/176de0 94/3191ed 99/83d0fa 100/daf9ff 100.0/117fff/0',.95),
    layer('curl','translate(540 -410) rotate(-26) scale(1220 1040)',
      '0/0c0959 57/0723b2 69/013edc 84/2a9eff 95/47c5ff 99/8eebff 100/d0ffff 100/000756/0',.98),
    layer('edge','translate(310 -325) rotate(29) scale(1140 665)',
      '0/cddaff 41/7dc1ff 76/067cf4 90/0058de 98/002dbf 100/0b36c0 100/002975/0',.95),
    layer('sea','translate(1230 1120) rotate(-29) scale(1180 645)',
      '0/060645 43/1b0e89 70/180ea3 89/2913c1 98/6142f5 100/8d80ff 100/392cff/0'),
    layer('flare','translate(1100 590) rotate(-39) scale(870 480)',
      '0/ae82ff 38/a86fff/0.52 100/ff4fcb/0',.9),
    layer('foam','translate(80 -250) rotate(19) scale(1620 705)',
      '0/17cfee/0 69/004ada/0 86/092cca/0.6 93/1827bd/0.85 97/0049f2/0.86 99/1a86ff/0.88 100/a1d8ff/0.91 100/152ede/0'),
    layer('back','translate(1120 1110) rotate(-14) scale(1250 494)',
      '0/0cddeb 30/0180ff 71/003ed3 91/051fb7 99/3342dd 100/547ef1 100/4435b0/0'),
    layer('deep','translate(1780 1210) rotate(-28) scale(1640 837)',
      '0/060436 60/1a045f 77/230982 91/3439da 97/2188ff 99/4fceff 100/c2fcff 100/6a55ff/0'),
    layer('sun','translate(233 35) rotate(7) scale(730 576)',
      '0/6fe9ff/0.7 69/0c66ff/0.22 100/0022b1/0')
  ].join('')
}

// The default plate follows the theme. Opaque colour layers provide real
// edges for the lens to bend. No directional lights or white foam at night.
function nightTide() {
  return `<defs><linearGradient id="water" x2=".94" y2=".12">
    <stop stop-color="#19294a"/><stop offset=".5" stop-color="#20345a"/><stop offset="1" stop-color="#2a2751"/>
  </linearGradient></defs>
  <rect width="1600" height="900" fill="#141d35"/>
  <path fill="#182343" d="M0 120C540 248 1050 375 1600 66V900H0Z"/>
  <path fill="url(#water)" d="M0 352C660 74 960 742 1600 284V900H0Z"/>
  <path fill="#1b2145" d="M0 544C580 785 1050 316 1600 489V900H0Z"/>
  <path fill="#131932" d="M0 582C640 330 700 896 1600 604V900H0Z"/>`
}

function ruler(width: number) {
  return `<defs><pattern id="grid" width="64" height="64" patternUnits="userSpaceOnUse">
    <path d="M0 64V0H64" fill="none" stroke="#dfebff" stroke-opacity=".86" stroke-width="3"/>
    <path d="M28 32h8m-4-4v8" stroke="#9caabd" stroke-width="1.5"/></pattern></defs>
    <rect width="100%" height="100%" fill="#141821"/>
    <rect x="${.29*width}" width="9" height="100%" fill="#ff774f"/>
    <rect x="${.71*width}" width="9" height="100%" fill="#40c6ff"/>
    <rect width="100%" height="100%" fill="url(#grid)"/>`
}

export function plate(index: number, aspect: number) {
  const w = Math.max(1,Math.round(900*aspect))
  const body = index === 0 ? `<g transform="translate(${Math.min(0,(w-1600)/2)} 0) scale(${Math.max(1,w/1600)} 1)">${document.documentElement.dataset.theme==='dark' ? nightTide() : tide()}</g>`
    : index === 3 ? ruler(w) :
      `<image width="${w}" height="900" preserveAspectRatio="xMidYMid slice" href="${artwork(index === 1 ? 'coast' : 'sun')}"/>`
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="900" viewBox="0 0 ${w} 900" preserveAspectRatio="none">
    <defs><linearGradient id="shade" x2="0" y2="1">
      <stop stop-color="#020728" stop-opacity=".14"/><stop offset=".30" stop-color="#000623" stop-opacity=".06"/>
      <stop offset=".76" stop-color="#000623" stop-opacity=".08"/><stop offset="1" stop-color="#01041c" stop-opacity=".44"/>
    </linearGradient></defs>
    ${body}<rect width="100%" height="100%" fill="url(#shade)"/>
  </svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}
