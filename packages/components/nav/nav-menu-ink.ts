import { bevel } from '../shared/bevel.js'

// A short-lived compositor map on the first and last menu lines. The upper
// and lower caps drag ink in opposite directions while the shell opens.
// Only the normal map is painted here. Glyphs remain in their real buttons.
function strip(side:number) {
  const canvas = document.createElement('canvas')
  canvas.width = 2
  canvas.height = 96
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  const pixels = ctx.createImageData(2,96)
  for (let i=0;i<192;i++) {
    const t = (side ? 95-(i >> 1) : i >> 1) / 96
    const ray = bevel(t / .47)
    pixels.data.set([128,128 + 174*ray.inward,0,255],i*4)
  }
  ctx.putImageData(pixels,0,0)
  return canvas.toDataURL()
}

export function prepareMenuOptics() {
  if (document.getElementById('vq-menu-ink')) return
  const map=strip(0), bottom=strip(1)
  if (!map || !bottom) return
  const key = 'vq-menu-ink'
  const svg = document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.id = key
  svg.setAttribute('aria-hidden','true')
  svg.style.cssText = 'position:absolute;width:0;height:0;pointer-events:none'
  svg.innerHTML = '<defs>'+[1,-1].map(sign=>`<filter id="${key}-${sign}" color-interpolation-filters="sRGB"
      x="0" y="0" width="100%" height="100%">
      <feImage href="${sign===1?map:bottom}" x="0" y="0" width="100%" height="100%" preserveAspectRatio="none" result="n"/>
      <feDisplacementMap in="SourceGraphic" in2="n" xChannelSelector="R" yChannelSelector="G" scale="${sign*28}"/>
    </filter>`).join('')+'</defs>'
  document.body.append(svg)
  const style=document.documentElement.style
  style.setProperty('--vq-menu-start','url(#'+key+'-1)')
  style.setProperty('--vq-menu-end','url(#'+key+'--1)')
}
