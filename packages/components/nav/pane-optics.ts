import { prepareMenuCurves } from './nav-menu-curves.js'
import { prepareMenuOptics } from './nav-menu-ink.js'
import { glassAllowed } from '../../dom/preferences.js'

// The normalized maps contain offsets, never page pixels. Round icons have a
// flat centre and their own radial slope, independent of the pane aspect ratio.
function normals(circle: boolean) {
  const side = 96
  const flat = circle ? 0 : .34
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = side
  const context = canvas.getContext('2d')
  if (!context) return
  const field = context.createImageData(side, side)
  for (let y = 0; y < side; y++) for (let x = 0; x < side; x++) {
    const u = (x + .5) / side - .5, v = (y + .5) / side - .5
    // Rounded-box distance, including the oblique normal where two edges meet.
    const a = Math.max(0, Math.abs(u) - flat), b = Math.max(0, Math.abs(v) - flat)
    const length = Math.sqrt(a * a + b * b)
    const edge = Math.min(1, Math.max(0, circle ? (length - .30) / .20 : (length - .055) / .105))
    const bend = edge * edge * (3 - 2 * edge) * 127 / (length || 1)
    const i = (y * side + x) * 4
    field.data[i] = 127.5 - Math.sign(u) * a * bend
    field.data[i + 1] = 127.5 - Math.sign(v) * b * bend
    field.data[i + 3] = 255
  }
  context.putImageData(field, 0, 0)
  return canvas.toDataURL()
}

const ns = 'http://www.w3.org/2000/svg'
function install(id: string, property: string, circle: boolean) {
  if (document.getElementById(id)) return
  const image = normals(circle)
  if (!image) return
  const svg = document.createElementNS(ns, 'svg')
  svg.setAttribute('aria-hidden', 'true')
  svg.style.cssText = 'position:absolute;inset:0;width:0;height:0;pointer-events:none'
  svg.innerHTML = `<defs><filter id="${id}" x="0" y="0" width="100%" height="100%"
      primitiveUnits="objectBoundingBox" color-interpolation-filters="sRGB">
    <feImage x="0" y="0" width="1" height="1" preserveAspectRatio="none" result="field"/>
    <feDisplacementMap in="SourceGraphic" in2="field" xChannelSelector="R" yChannelSelector="G" scale=".115"/>
  </filter></defs>`
  const map = svg.querySelector('feImage')!
  map.setAttribute('href', image)
  document.body.append(svg)
  document.documentElement.style.setProperty(property, 'url(#' + id + ')')
}

/** Blink composites an SVG displacement in a backdrop filter. WebKit and Gecko
 * accept the syntax but can drop the whole blur chain, so retain CSS diffusion there. */
export function prepareOptics() {
  prepareMenuCurves()
  if (!glassAllowed()) return
  if (document.documentElement.dataset.tier==='L2') prepareMenuOptics()
  if (!/Chrome\//.test(navigator.userAgent) ||
    !CSS.supports('backdrop-filter', 'url(#vq-pane-bevel)')) return
  if (document.documentElement.dataset.tier === 'L2') install('vq-pane-bevel','--vq-pane-map',false)
  if (document.getElementById('vq-icon-bevel')) return
  for (const icon of document.querySelectorAll('.vq-nav-icon:not([hidden],.vq-nav-edge-top *)')) {
    if (!icon.getClientRects().length || getComputedStyle(icon).visibility !== 'visible') continue
    install('vq-icon-bevel','--vq-icon-bend',true)
    break
  }
}
