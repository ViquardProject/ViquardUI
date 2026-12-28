import { inspector } from './surfaces/inspector.js'
import { sheet } from './surfaces/sheet.js'
import { actions, layer, share } from './surfaces/layer.js'
import { dock } from './surfaces/dock.js'
import { dial, disclosures, wizard } from './surfaces/interactive.js'
import { carousel } from './surfaces/carousel.js'
import { viewer } from './surfaces/media.js'
import { bindAdjust, sliderMarkup } from './adjust.js'
import { renderSurface } from './surfaces/render.js'
import type { Copy } from './shared/copy.js'
import type { SurfaceKind, SurfaceOptions } from './surfaces/model.js'

export type { SurfaceKind, SurfaceChange, SurfaceOptions, SurfaceItem } from './surfaces/model.js'
export { surfaceLandscape } from './surfaces/art.js'
export type { SurfaceIcon } from './surfaces/icons.js'
export function surfaceMarkup(options:SurfaceOptions,copy:Copy={}) {
  return renderSurface(options,copy,sliderMarkup)
}

const bound=new WeakSet<HTMLElement>()

/** Bind a surface or a container of surfaces. Abort before replacing the markup. */
export function bindSurface(root:HTMLElement,signal:AbortSignal) {
  if(signal.aborted) return
  const selector='[data-vq-surface]'
  const nodes=root.matches(selector) ? [root] : root.querySelectorAll<HTMLElement>(selector)
  for(const host of nodes) {
    if(bound.has(host)) continue
    bound.add(host)
    signal.addEventListener('abort',()=>bound.delete(host),{once:true})
    const kind=host.dataset.vqSurface as SurfaceKind
    switch(kind) {
      case 'accordion':
      case 'notifications': disclosures(host,signal); break
      case 'dial': dial(host,signal); break
      case 'wizard': wizard(host,signal); break
      case 'dock': dock(host,signal); break
      case 'carousel': carousel(host,signal); break
      case 'sheet': sheet(host,layer(host,signal),signal); break
      case 'actions':
      case 'commands': actions(host,layer(host,signal),signal); break
      case 'share': share(host,layer(host,signal),signal); break
      case 'viewer': viewer(host,layer(host,signal),signal); break
      case 'inspector':
        bindAdjust(host,signal)
        inspector(host,layer(host,signal),signal)
        break
    }
  }
}
