import { transferTables } from '../../core/optics.js'

// The visible rail extends beyond the travel path. Its label and the
// enlarged hit area must not contribute any samples to the optical plane.
export function switchBounds(toggle:HTMLElement) {
  const axis = toggle.querySelector('.vq-adjust-axis')?.getBoundingClientRect()
  const path = toggle.querySelector('.vq-adjust-path')?.getBoundingClientRect()
  if (!axis || !path) return new DOMRect()
  return new DOMRect(axis.left,path.top,axis.width,path.height)
}

// Integrate the same reflected rays that paint the track. Only the curved
// shoulder has alpha. A stationary L1 canvas notices these inherited RGB
// values via its existing palette observer, even after a wallpaper change.
export function switchPaper(toggle:HTMLElement,{width,height,data}:ImageData) {
  const {linear,encoded} = transferTables()
  const north = [0,0,0,0], south = [0,0,0,0]
  for (let y=0,i=0;y<height;y++) {
    const sum = y<height/2 ? north : south
    for (let x=0;x<width;x++,i+=4) {
      const weight = data[i+3]!
      if (!weight) continue
      for (let c=0;c<3;c++) sum[c] = sum[c]! + weight*linear[data[i+c]!]!
      sum[3] = sum[3]! + weight
    }
  }
  if (!north[3] || !south[3]) return clearSwitchPaper(toggle)
  function write(name:string, sum:number[]) {
    const rgb = sum.slice(0,3).map(value=>encoded[Math.round(4096*value/sum[3]!)])
    toggle.style.setProperty('--vq-switch-'+name,'rgb('+rgb.join(',')+')')
  }
  write('north',north)
  write('south',south)
  write('paper',north.map((v,i)=>v+south[i]!))
}

export function clearSwitchPaper(toggle:HTMLElement) {
  for (const prop of ['north','south','paper']) toggle.style.removeProperty('--vq-switch-'+prop)
}
