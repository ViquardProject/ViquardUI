import { systemAppearance } from '../../packages/dom/preferences.js'
import { bindAdjust } from '../../packages/components/adjust.js'
import { bindSpecular, bindRadiance } from '../../packages/components/basic.js'
import { disclosure } from '../../packages/components/nav.js'
import { bindSelectField } from '../../packages/components/data.js'

// The recording stays pixel-for-pixel independent of the playback controls.
const life = new AbortController()
const { signal } = life
systemAppearance(signal)
for (const field of document.querySelectorAll<HTMLSelectElement>('.vq-select-field select')) {
  bindSelectField(field, 'vq-' + field.id + '-picker', signal)
}
bindAdjust(document.body,signal)
bindSpecular(document.body, signal)
bindRadiance(document.body, signal)
disclosure(document.body,signal)
window.addEventListener('pagehide', event => { if (!event.persisted) life.abort() }, { signal })
