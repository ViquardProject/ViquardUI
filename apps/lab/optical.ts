import { requestFrame, cancelFrame } from "../../packages/dom/scheduler.js"
import { createRenderer, textureSize } from '../../packages/glass/index.js'
import { bindOptics } from '../../packages/dom/optics.js'
import { opticsLimits } from '../../packages/tokens/budget.js'
import type { Open, Snapshot } from './bridge.js'
import { paintType } from './lettering.js'

type Renderer = ReturnType<typeof createRenderer>

function raster(renderer: Renderer, ready: () => void, failure: () => void) {
  const texture = document.createElement('canvas')
  texture.width = textureSize.width
  texture.height = Math.min(40,Math.floor(opticsLimits.uploadKiB * 1024 / 4 / texture.width))
  const ctx = texture.getContext('2d', { alpha: false, willReadFrequently: true })
  if (!ctx || !texture.height || textureSize.height % texture.height) throw new Error('No raster source')
  let last = '', pending = 0, revision = -1
  const source = { u: 0, v: 0, du: 1, dv: 1 }
  // At most one strip per animation frame. Never draw a partial revision.
  function prepare(frame: Snapshot) {
    const image = frame.image
    const drawLetters = paintType(frame, textureSize.width, textureSize.height)
    revision = frame.revision
    cancelFrame(pending)
    last = image.src
    let row = 0
    function upload() {
      if (image.src !== last || revision !== frame.revision || !image.complete || !image.naturalWidth) {
        last = ''
        pending = 0
        return
      }
      try {
        ctx!.drawImage(image, 0, -row, textureSize.width, textureSize.height)
        drawLetters(ctx!, row)
        renderer.upload(texture, row)
        row += texture.height
        if (row < textureSize.height) pending = requestFrame(upload)
        else { pending = 0; ready() }
      } catch {
        failure()
      }
    }
    pending = requestFrame(upload)
  }
  function stage(s: Snapshot) {
    if (!s.image.complete || !s.image.naturalWidth || !s.width || !s.height) return false
    if (last !== s.image.src || revision !== s.revision) {
      if (!s.image.src.startsWith('data:image/svg+xml;charset=utf-8,')) throw new Error('Unregistered artwork')
      prepare(s)
    }
    if (pending) return false
    source.u = s.x / s.width
    source.v = s.y / s.height
    source.du = s.diameter / s.width
    source.dv = s.diameter / s.height
    return true
  }
  return { source, stage, release() {
    cancelFrame(pending)
    texture.width = texture.height = 0
  } }
}

const open: Open = (failure,backing) => {
  const session = new AbortController()
  const binding = bindOptics(createRenderer,session.signal,failure,draw,backing)
  if (!binding) throw new Error('Optics unavailable')
  let scene: Snapshot | undefined
  let art: ReturnType<typeof raster>
  try { art = raster(binding.renderer,draw,failure) }
  catch (error) { session.abort(); throw error }
  function draw(): void {
    if (session.signal.aborted || !scene || document.hidden || !binding || binding.held()) return
    try {
      if (scene.image.parentElement!.hidden || scene.detached ||
          scene.host.closest('#lab-viewer[data-mode="2"]') || !art.stage(scene)) return binding.renderer.hide()
      const { diameter, skin, strain, diffusion, contact } = scene
      binding.draw({
        element: skin, width: diameter, height: diameter, mode: 0, lift: scene.lift, strain, diffusion, contact,
        direction: 1, fill: 0, left: 0, right: 0,
        light: -.68 + .94 * scene.tilt + 1.55 * ((scene.x + diameter/2)/scene.width - .5) + .4*contact[0]*scene.lift
      }, art.source)
    } catch { failure() }
  }
  return {
    draw(frame) { scene = frame; draw() },
    release() { session.abort(); art.release() }
  }
}

document.dispatchEvent(new CustomEvent<Open>('vq-optical-ready', { detail: open }))
