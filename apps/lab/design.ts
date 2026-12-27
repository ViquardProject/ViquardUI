import { applyDesign,parseDesign } from '../../packages/dom/config.js'

// The only writable state is the gallery's authored configuration. Form
// values, credentials, previews and live application data never enter it.
export function galleryDesign(signal:AbortSignal) {
  const root=document.documentElement
  const source=document.getElementById('lab-design')!
  const design=parseDesign(JSON.parse(source.textContent!))
  // Preferences own the current theme and tint, even after changing tier.
  const {tint, ...style}=design
  applyDesign(root,{...style,theme:'system'},signal)
  return design
}
