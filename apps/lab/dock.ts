import { systemAppearance } from '../../packages/dom/preferences.js'
import { bindSpecular } from '../../packages/components/basic.js'
import { mountBottomBar } from './nav-bottom.js'

const lifetime = new AbortController()
const { signal } = lifetime
const root = document.documentElement
const theme = new URLSearchParams(location.search).get('theme')
systemAppearance(signal, theme)
if (location.protocol === 'file:') {
  document.getElementById('replay')!.setAttribute('href', '../artifacts/controls-replay.html?component=dock')
}
bindSpecular(document.body, signal)
mountBottomBar(document.getElementById('C10')!, signal)
window.addEventListener('pagehide', event => { if (!event.persisted) lifetime.abort() }, { signal })
root.dataset.ready = 'true'
