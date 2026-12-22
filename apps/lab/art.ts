import { artwork } from './studio-parts.js'

// All three views (rest, local displacement and WebGL) share a single crop.
// Flat swatches and the calibration grid remain available for comparisons.
const swatches = ['#414247', '#2e5171']

export function wallpaper(index: number, ratio: number) {
  if (!(index % 4)) {
    const width = Math.round(Math.max(1,ratio)*300)
    return image(`<defs><linearGradient id="depth" x2="0" y2="1">
      <stop stop-color="#05162b" stop-opacity=".16"/><stop offset=".68" stop-color="#061634" stop-opacity=".28"/>
      <stop offset="1" stop-color="#04132a" stop-opacity=".67"/></linearGradient></defs>
      <image width="${width}" height="300" preserveAspectRatio="xMidYMin slice" href="${artwork('coast')}"/>
      <rect width="100%" height="100%" fill="url(#depth)"/>`,width)
  }
  if (index % 4 === 3) return grid()
  return image(`<path fill="${swatches[index % 4 - 1]}" d="M0 0h1200v300H0z"/>`)
}

function grid() {
  return image(`<defs><pattern id="p" width="40" height="40" patternUnits="userSpaceOnUse">
    <path d="M0 40V0H40" fill="none" stroke="#fff" stroke-width="4"/>
    <path d="M20 17v6m-3-3h6" stroke="#999" stroke-width="1.25"/>
  </pattern></defs><rect width="1200" height="300" fill="#161b25"/>
  <rect x="440" width="760" height="300" fill="url(#p)"/>`)
}

function image(content: string, width = 1200) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="300"
    viewBox="0 0 ${width} 300" preserveAspectRatio="none">${content}</svg>`
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg)
}
