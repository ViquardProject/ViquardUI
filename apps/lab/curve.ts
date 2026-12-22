// One precomputed vector field for both the local type specimen and page lens.
// The source radius increases through the core, then decreases in the bevel.
// The reversed radial derivative returns a compressed mirror image at the rim.
function curve(t: number) {
  const edge = Math.min(1, Math.max(0, (t - .81) / .19))
  const fold = edge * edge * (3 - 2 * edge)
  return 1 - .36 * fold
}

function vectorMap() {
  const canvas = document.createElement('canvas')
  const n = 300
  canvas.width = canvas.height = n
  const ctx = canvas.getContext('2d')
  if (!ctx) return ''
  const pixels = ctx.createImageData(n, n)
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (y * n + x) * 4
    const u = (x + .5) / n - .5, v = (y + .5) / n - .5
    const amount = (curve(2 * Math.sqrt(u*u + v*v)) - 1) * 255 / .72
    pixels.data[i] = 127.5 + u * amount
    pixels.data[i+1] = 127.5 + v * amount
    pixels.data[i+3] = 255
  }
  ctx.putImageData(pixels, 0, 0)
  return canvas.toDataURL()
}

export function createCurve(signal: AbortSignal) {
  let definition: SVGSVGElement | undefined
  let diameter = 0
  let lift = 0
  function focus(value: number) {
    lift = value
    definition?.querySelector('feDisplacementMap')!.setAttribute('scale', String(diameter * .72 * (.32 + .68 * lift)))
  }
  function create() {
    const url = vectorMap()
    if (!url) return
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'svg')
    node.setAttribute('aria-hidden', 'true')
    node.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;pointer-events:none'
    node.innerHTML = `<defs><filter id="lab-curve" x="0" y="0" width="100%" height="100%"
      color-interpolation-filters="sRGB" primitiveUnits="userSpaceOnUse">
      <feImage href="${url}" result="normals" preserveAspectRatio="none" x="0" y="0"/>
      <feDisplacementMap in="SourceGraphic" in2="normals" xChannelSelector="R" yChannelSelector="G"/>
    </filter></defs>`
    node.querySelector('feImage')!.setAttributeNS('http://www.w3.org/1999/xlink', 'xlink:href', url)
    document.body.append(node)
    return node
  }
  function resize(size: number) {
    if (!definition) definition = create()
    if (!definition || !size) return false
    if (diameter !== size) {
      const image = definition.querySelector('feImage')!
      image.setAttribute('width', String(size))
      image.setAttribute('height', String(size))
      diameter = size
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
