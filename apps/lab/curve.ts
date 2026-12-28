import { capRay } from '../../packages/core/optics.js'

// SVG maps encode CSS displacements in two colour channels. The reflected
// field contains the same scenery at 46% scale, including the *outside* of
// the rim. This avoids clipping the ray source to the button's bounding box.
export const returnScale = .46

function vectorMap(reflected: boolean) {
  const canvas = document.createElement('canvas')
  const n = 300
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const pixels = ctx.createImageData(n,n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4
    const u = (x + .5) / n - .5, v = (y + .5) / n - .5
    const rho = Math.sqrt(u*u + v*v)*2
    const ray = capRay(rho,1)
    const reach = Math.min(1.99,rho+ray.outside)
    const offset = reflected ? returnScale*reach-rho : -ray.bend
    const amount = offset / Math.max(.0001,rho) * 255 / .5
    pixels.data[i] = 127.5 + u * amount
    pixels.data[i+1] = 127.5 + v * amount
    pixels.data[i+3] = 255
  }
  ctx.putImageData(pixels,0,0)
  return canvas.toDataURL()
}

function path(id: string, map: string) {
  return `<filter id="${id}" x="0" y="0" width="100%" height="100%"
    color-interpolation-filters="sRGB" primitiveUnits="userSpaceOnUse">
    <feImage href="${map}" result="normals" preserveAspectRatio="none" x="0" y="0"/>
    <feDisplacementMap in="SourceGraphic" in2="normals" xChannelSelector="R" yChannelSelector="G"/>
  </filter>`
}

export function createCurve(signal: AbortSignal) {
  let definition: SVGSVGElement | undefined
  let diameter = 0
  let lift = 0
  function focus(value: number) {
    lift = value
    definition?.querySelector('feDisplacementMap')!.setAttribute('scale',String(diameter * .5 * (.82 + .18*lift)))
  }
  function create() {
    const map = vectorMap(false), outside = vectorMap(true)
    if (!map || !outside) return
    const node = document.createElementNS('http://www.w3.org/2000/svg','svg')
    node.setAttribute('aria-hidden','true')
    node.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;pointer-events:none'
    node.innerHTML = '<defs>' + path('lab-curve',map) + path('lab-reflect',outside) + '</defs>'
    for (const el of node.querySelectorAll('feImage')) {
      el.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href',el.getAttribute('href')!)
    }
    document.body.append(node)
    return node
  }
  function resize(size: number) {
    if (!definition) definition = create()
    if (!definition || !size) return false
    if (diameter !== size) {
      for (const image of definition.querySelectorAll('feImage')) {
        image.setAttribute('width', String(size))
        image.setAttribute('height', String(size))
      }
      diameter = size
      definition.querySelector('#lab-reflect feDisplacementMap')!.setAttribute('scale',String(size*.5))
      focus(lift)
    }
    return true
  }
  function clear() {
    definition?.remove()
    definition = undefined
    diameter = 0
  }
  signal.addEventListener('abort', clear, { once: true })
  return { resize, clear, focus }
}
