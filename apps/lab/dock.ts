import { systemAppearance } from '../../packages/dom/preferences.js'
import { bindSpecular } from '../../packages/components/basic.js'
import { bottomBar } from './nav-bottom.js'
import { monitor } from '../../packages/dom/pressure.js'

const lifetime = new AbortController()
const { signal } = lifetime
const root = document.documentElement
const theme = new URLSearchParams(location.search).get('theme')
monitor(signal, systemAppearance(signal, theme))
const replay = document.querySelector<HTMLAnchorElement>('#replay')!
if (root.hasAttribute('data-recording')) {
  replay.href = 'controls-replay.html?component=dock'
  replay.hidden = false
}
bindSpecular(document.body, signal)
bottomBar.mount?.(document.getElementById('C10')!, signal)
window.addEventListener('pagehide', event => { if (!event.persisted) lifetime.abort() }, { signal })
root.dataset.ready = 'true'
