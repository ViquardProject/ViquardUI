// Optional colour swatches are shared with the optical sampler. No DOM or media capture.
const papers: HTMLCanvasElement[] = []
let night = false

type Gradient=(c:string[],x:number,y:number,w:number,h:number)=>CanvasGradient
// The same matte colour field supplies the DOM, all registered edges and
// the refracted copy. Preserve a low-contrast contour for parallax without
// adding a luminous stripe, even when the texture is stretched across a row.
function twilight(ctx:CanvasRenderingContext2D,tint:Gradient,variant:number) {
  const palette=[
    ['#252a39','#2a3545','#262631','#252634'],
    ['#232939','#282c46','#2e293e','#232437'],
    ['#2d2637','#392c40','#302937','#302532'],
    ['#212f37','#233841','#243340','#1d2d38'],
    ['#29293d','#2f2f46','#342c40','#272739']
  ][variant]!
  ctx.fillStyle=tint(palette.slice(0,3),0,0,416,0)
  ctx.fillRect(0,0,416,208)
  const y=[110,122,148,98,136][variant]!
  ctx.fillStyle=tint([palette[3]!,palette[0]!],0,96,0,208)
  ctx.beginPath()
  ctx.moveTo(0,y)
  ctx.bezierCurveTo(140,y-42,248,238-y,416,250-y)
  ctx.lineTo(416,208)
  ctx.lineTo(0,208)
  ctx.fill()
}

function ribbons(ctx:CanvasRenderingContext2D,tint:Gradient,variant:number) {
  const colours=[
    ['#f1f6ff','#c7dafe','#b9bfff','#bba3fb','#94cdff','#d2fbff','#adbcff','#d0d5ff'],
    ['#fff7f4','#efe0ff','#ffc9c7','#ffcfb8','#d0c1ff','#ece4ff','#ffe5ec','#bedcff'],
    ['#f4faff','#c9f1f2','#9ce3f8','#a4c7ff','#9bddff','#d9fff8','#afe9f0','#c5c9fd'],
    ['#fcf6ff','#e5ddff','#b2bdff','#a2c8fb','#f9c7e8','#ffe6ed','#d8c3ff','#bddeff']
  ]
  const c=colours[variant-1]!
  ctx.fillStyle=tint(c.slice(0,3),56,0,342,211)
  ctx.fillRect(0,0,416,208)
  const arcs=[
    [211,10,312,201,127,122,96,371,36],
    [94,141,214,46,70,179,122,287,197],
    [13,157,146,271,29,88,204,296,127],
    [180,84,260,142,32,210,139,198,76]
  ][variant-1]!
  const [y,a,b,k,m,v,e,f,h]=arcs as [number,number,number,number,number,number,number,number,number]
  ctx.fillStyle=tint(c.slice(3,6),153,195,238,70)
  ctx.beginPath()
  ctx.moveTo(-1,y)
  ctx.bezierCurveTo(110,a,b,k,417,m)
  ctx.lineTo(417,210)
  ctx.lineTo(-1,210)
  ctx.fill()
  ctx.fillStyle=tint([c[6]!,c[7]!,c[5]!],265,204,310,66)
  ctx.beginPath()
  ctx.moveTo(-1,v)
  ctx.bezierCurveTo(163,e,f,h,417,variant===3?200:42)
  ctx.lineTo(417,210)
  ctx.lineTo(-1,210)
  ctx.fill()
  ctx.fillStyle=tint(['#ffffff00','#ffffff70','#ffffff00'],95,78,255,196)
  ctx.beginPath()
  ctx.moveTo(0,y)
  ctx.bezierCurveTo(110,a,b,k,416,m)
  ctx.bezierCurveTo(b,k+42,110,a+49,0,y+15)
  ctx.fill()
}

function swatch(dark: boolean, variant:number) {
  const sheet = document.createElement('canvas')
  const ctx = sheet.getContext('2d')
  if (!ctx) return
  sheet.width = 416
  sheet.height = 208
  const tint = (colors: string[], x: number, y: number, w: number, h: number) => {
    const gradient = ctx.createLinearGradient(x, y, w, h)
    colors.forEach((value, index) => gradient.addColorStop(index / (colors.length - 1), value))
    return gradient
  }
  if (dark) { twilight(ctx,tint,variant); return sheet }
  if (variant) { ribbons(ctx,tint,variant); return sheet }
  ctx.fillStyle = tint(['#fdfdff','#dee2fd','#98d9ff'],0,0,390,120)
  ctx.fillRect(0,0,416,208)
  ctx.fillStyle = tint(['#b6caff','#8fceff','#ebf6ff'],74,76,206,174)
  ctx.beginPath()
  ctx.moveTo(0,95)
  ctx.bezierCurveTo(132,248,251,-12,416,44)
  ctx.lineTo(416,208)
  ctx.lineTo(0,208)
  ctx.fill()
  ctx.fillStyle = tint(['#b2bdfd','#ffe0e9','#cbbdff'],234,107,299,202)
  ctx.beginPath()
  ctx.moveTo(138,208)
  ctx.bezierCurveTo(178,104,368,168,416,20)
  ctx.lineTo(416,208)
  ctx.fill()
  return sheet
}

export function backdrop(variant=0) {
  const root = document.documentElement
  if (!root.hasAttribute('data-scenery') || root.dataset.contrast === 'true' || root.dataset.solid === 'true') return
  const dark = root.dataset.theme === 'dark'
  if (night !== dark) { papers.length=0; night=dark }
  const image=papers[variant] || swatch(dark,variant)
  if (image) papers[variant]=image
  return image
}

export function scenery(signal: AbortSignal) {
  const root = document.documentElement
  let current: HTMLCanvasElement | undefined
  function update() {
    const next = backdrop()
    if (current === next) return
    current = next
    for (let i=0;i<5;i++) {
      const image=backdrop(i)
      const token='--lab-paper-'+i
      if (image) root.style.setProperty(token, 'url("'+image.toDataURL()+'")')
      else root.style.removeProperty(token)
    }
    if (!next) papers.length=0
  }
  const view = new MutationObserver(update)
  view.observe(root, { attributeFilter: ['data-scenery','data-theme','data-solid','data-contrast'] })
  signal.addEventListener('abort', () => view.disconnect(), { once: true })
  update()
}
