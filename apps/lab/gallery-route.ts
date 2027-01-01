import { tabMotion } from '../../packages/dom/transitions.js'
import { folderMotion } from '../../packages/components/nav.js'
import { playground } from './playground.js'
import type { mountGallery } from './examples.js'

const get = (key: string) => document.getElementById('lab-' + key)!

// The fragment belongs to the scene or editor. A skip link only moves focus.
function skipNavigation(event: MouseEvent) {
  if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
  event.preventDefault()
  const main = get('main')
  // A focusable main can receive focus on a WebKit click inside settings
  // and dismiss the panel before the checkbox or button gets its click.
  const target = main.dataset.scene ? get('studio') : main.querySelector<HTMLElement>(
    '#lab-example .lab-card, #lab-results:not([hidden]) a, .lab-section:not([hidden]) .lab-card:not([hidden])'
  ) ?? get('clear')
  window.scrollTo({top:0,behavior:'instant'})
  target.focus({preventScroll:true})
}

function folders(side: HTMLElement, signal: AbortSignal) {
  side.querySelectorAll<HTMLElement>('.lab-disclose').forEach(button => {
    const list = document.getElementById(button.getAttribute('aria-controls')!)!
    const fold = folderMotion(button, list, signal)
    button.addEventListener('click', () => fold(button.getAttribute('aria-expanded') !== 'true'), { signal })
    list.addEventListener('keydown', event => {
      if (event.key !== 'Escape') return
      event.preventDefault()
      fold(false)
      button.focus()
    }, { signal })
  })
}

export function directory(signal: AbortSignal, close: () => void, reveal: () => void) {
  const side = get('sidebar')
  get('skip').addEventListener('click', skipNavigation, { signal })
  folders(side, signal)
  return (gallery: ReturnType<typeof mountGallery>) => {
    const arrive = tabMotion(signal)
    const display = playground(gallery, signal, arrive)
    const links = side.querySelectorAll<HTMLAnchorElement>('.lab-directory a')
    let current = ''
    function mark(id: string) {
      for (const link of links) {
        if (link.hash === '#' + id) link.setAttribute('aria-current', 'location')
        else link.removeAttribute('aria-current')
      }
    }
    const leave = () => {
      if (!current) return
      if (location.hash.split('-')[0] === '#' + current) history.replaceState(null, '', '#all')
      current = ''
      display('')
      mark('')
    }
    const route = () => {
      const target = location.hash.slice(1)
      const id = target.split('-')[0]!
      if (gallery.has(id) && (target === id || current === id)) {
        close()
        if (current === id && target !== id) return
        const card = document.getElementById(id)!
        const changed = current !== id
        if (changed) {
          if (!current) reveal()
          current = id
          display(id)
        }
        mark(id)
        card.focus({ preventScroll: true })
        window.scrollTo({top:0,behavior:'instant'})
        if (changed && document.documentElement.dataset.ready) arrive(get('example'))
      } else {
        const exiting = current && !get('main').dataset.scene
        leave()
        if (target === 'all' || exiting) { close(); reveal() }
        if (gallery.has(id)) mark(id)
      }
    }
    window.addEventListener('hashchange', route, { signal })
    document.addEventListener('click', event => {
      const link = event.target instanceof Element && event.target.closest<HTMLAnchorElement>(
        '.lab-directory a,.lab-source,.lab-brand a,#lab-path a')
      if (!link || event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.altKey || event.shiftKey) return
      event.preventDefault()
      if (location.hash !== link.hash) history.pushState(null, '', link.hash)
      route()
    }, { signal })
    route()
    return leave
  }
}
