// A live edit can change just the type or padding, leaving the frame
// untouched. Omitted labels retain their boxes so they can reappear.
function watchLabels(node:HTMLElement,labels:HTMLElement[],remeasure:()=>void,signal:AbortSignal) {
  if(!window.ResizeObserver)return window.addEventListener('resize',remeasure,{signal})
  const observer=new ResizeObserver(remeasure)
  observer.observe(node)
  for(const label of labels)observer.observe(label,{box:'border-box'})
  signal.addEventListener('abort',()=>observer.disconnect(),{once:true})
}

// A series can have more labels than the axis can hold. Keep the selected
// point legible first, then the ends, then evenly spaced intermediate ticks.
export function axisLabels(ticks:HTMLElement[],signal:AbortSignal) {
  const last=ticks.length-1, axis=ticks[0]!.parentElement!
  let active=last, positions:{x:number;radius:number}[]=[], stride=1
  function layout(index:number) {
    active=index
    const keep=new Set<number>()
    function tryLabel(i:number){
      const p=positions[i]
      if(!p)return
      for(const j of keep){
        const q=positions[j]!
        if(Math.abs(p.x-q.x)<p.radius+q.radius+5)return
      }
      keep.add(i)
    }
    tryLabel(active);tryLabel(0);tryLabel(last)
    for(let i=stride;i<last;i+=stride)tryLabel(i)
    ticks.forEach((tick,i)=>tick.toggleAttribute('data-omit',!keep.has(i)))
  }
  function measure(){
    const width=axis.clientWidth
    if(!width)return
    const sizes=ticks.map(t=>t.offsetWidth)
    const divisions=Math.max(1,Math.floor(width/(Math.max(...sizes)+5)))
    stride=Math.max(1,Math.ceil(last/divisions))
    positions=sizes.map((size,i)=>{
      const radius=size/2, x=Math.max(radius-6,Math.min(width-radius+6,width*i/last))
      ticks[i]!.style.left=x+'px'
      return {x,radius}
    })
    layout(active)
  }
  measure()
  watchLabels(axis,ticks,measure,signal)
  return layout
}

export function comparisonLabels(frame:HTMLElement,signal:AbortSignal) {
  const captions=Array.from(frame.querySelectorAll('span'))
  let cut=50, thresholds:number[]=[]
  function layout(n:number){
    cut=n
    captions.forEach((caption,i)=>caption.toggleAttribute('data-omit',(i?100-n:n)<thresholds[i]!))
  }
  function measure(){
    // Preserve fractions at the centre of odd-width frames. Rounding a
    // 96.5px caption up to 97 would hide both labels at a 50/50 split.
    const bounds=frame.getBoundingClientRect()
    if(!bounds.width)return
    thresholds=captions.map((caption,i)=>{
      const box=caption.getBoundingClientRect()
      const edge=i?bounds.right-box.left:box.right-bounds.left
      return (edge+3)*100/bounds.width
    })
    layout(cut)
  }
  measure()
  watchLabels(frame,captions,measure,signal)
  return layout
}
