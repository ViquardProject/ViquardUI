// Change only the luminance range in competition with foreground ink.
// These coefficients are our web approximation, not system material values.
// The two curves operate on a blurred live backdrop, never on DOM glyphs.
export function opticalGain(y:number,ink:'white'|'black') {
  if(ink==='white') {
    // A smooth shoulder keeps shadows unchanged. Scale RGB together so a
    // highlight retains its chromaticity rather than clipping to grey.
    const knee=.045, span=.115
    if(y<=knee)return 1
    return (knee+span*(y-knee)/(span+y-knee))/y
  }
  // For dark glyphs, lift just the low end of the range. At the white
  // point the response and its derivative are both the identity.
  const toe=.25
  if(y>=.6)return 1
  const t=1-y/.6
  const raised=y+toe*t*t
  return (1-raised)/(1-y)
}

// Do the transfer at display precision. Encoding the input into an 8-bit
// linear buffer first would posterize the darkest parts of a photograph.
export function displayGain(x:number,ink:'white'|'black') {
  if(x===0 && ink==='white' || x===1 && ink==='black')return 1
  const y=x<=.04045 ? x/12.92 : ((x+.055)/1.055)**2.4
  const gain=opticalGain(y,ink)
  const level=ink==='white' ? y*gain : 1-(1-y)*gain
  const target=level<=.0031308 ? 12.92*level : 1.055*level**(1/2.4)-.055
  return ink==='white' ? target/x : (1-target)/(1-x)
}

function curve(ink:'white'|'black') {
  const values=Array.from({length:257},(_,i)=>displayGain(i/256,ink).toFixed(5)).join(' ')
  const matrix='0.2126 0.7152 0.0722 0 0 '.repeat(3)+'0 0 0 1 0'
  const transfer=['R','G','B'].map(c=>`<feFunc${c} type="table" tableValues="${values}"/>`).join('')
  // White ink: C * gain. Black ink: 1 - (1-C) * gain.
  const inverse=ink==='black' ? 1 : 0
  return `<filter id="lab-tone-${ink}" x="0" y="0" width="100%" height="100%" color-interpolation-filters="sRGB">
    <feColorMatrix in="SourceGraphic" type="matrix" values="${matrix}"/>
    <feComponentTransfer result="gain">${transfer}</feComponentTransfer>
    <feComposite in="SourceGraphic" in2="gain" operator="arithmetic" k1="1" k3="${-inverse}" k4="${inverse}"/>
  </filter>`
}

export function backdropTone(signal:AbortSignal) {
  // WebKit accepts URL syntax in supports() but doesn't render the graph
  // on backdrop-filter. Keep native blur and the sampled exposure there.
  if(!/Chrome\//.test(navigator.userAgent) || !CSS.supports('backdrop-filter','url(#local)'))return
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg')
  svg.setAttribute('aria-hidden','true')
  svg.style.cssText='position:fixed;width:0;height:0;pointer-events:none'
  svg.innerHTML='<defs>'+curve('white')+curve('black')+'</defs>'
  document.body.append(svg)
  const root=document.documentElement
  root.setAttribute('data-backdrop-tone','')
  signal.addEventListener('abort',()=>{
    svg.remove()
    root.removeAttribute('data-backdrop-tone')
  },{once:true})
}
