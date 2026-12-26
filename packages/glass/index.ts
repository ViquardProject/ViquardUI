import { fragment, vertex } from './shader.js'

import type { Limits, Geometry, Source } from '../core/optics.js'
export type { Limits } from '../core/optics.js'
export interface Frame extends Geometry { element: HTMLElement }

export const textureSize = { width: 1024, height: 256 } as const

function createProgram(gl: WebGL2RenderingContext) {
  const program = gl.createProgram()
  if (!program) throw new Error('No optical program')
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]] as const) {
    const stage = gl.createShader(type)
    if (!stage) throw new Error('No shader')
    gl.shaderSource(stage, source)
    gl.compileShader(stage)
    gl.attachShader(program, stage)
    gl.deleteShader(stage)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    throw new Error(gl.getProgramInfoLog(program) || 'Optical link failed')
  }
  gl.useProgram(program)
  // One static attribute avoids desktop drivers emulating attribute zero.
  const triangle = gl.createBuffer()
  if (!triangle) throw new Error('No lens geometry')
  gl.bindBuffer(gl.ARRAY_BUFFER, triangle)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 2, 0, 0, 2]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)
  return { program, triangle }
}

function bindTexture(gl: WebGL2RenderingContext, limits: Limits) {
  const texture = gl.createTexture()
  if (!texture) throw new Error('Cannot allocate texture')
  const target = gl.TEXTURE_2D
  gl.bindTexture(target, texture)
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE)
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE)
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  const bytes = textureSize.width * textureSize.height * 4
  if (bytes + limits.uploadKiB * 1024 > limits.managedMiB * 1048576) throw new RangeError('Texture budget')
  gl.texStorage2D(target, 1, gl.RGBA8, textureSize.width, textureSize.height)
  function upload(strip: HTMLCanvasElement, y: number) {
    const { width, height } = strip
    if (width * height * 4 > limits.uploadKiB * 1024 || width !== textureSize.width ||
      !height || y < 0 || y + height > textureSize.height) throw new RangeError('Source budget')
    gl.texSubImage2D(target, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, strip)
    if (gl.getError() !== gl.NO_ERROR) throw new Error('Texture upload failed')
  }
  return { texture, upload }
}

function uniforms(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const location = (key: string) => gl.getUniformLocation(program, key)
  const size = location('size'), region = location('region'), light = location('light')
  const tip = location('tipOffset')
  const control = location('control'), extent = location('extent')
  const accent = location('accent'), surface = location('surface')
  const checked = location('checked'), neutral = location('neutral'), focus = location('focus')
  function setColor(target: WebGLUniformLocation | null, rgb: number) {
    gl.uniform3f(target, (rgb >> 16) / 255, ((rgb >> 8) & 255) / 255, (rgb & 255) / 255)
  }
  function colors(ink: number, bg: number, on = ink, rail = bg >> 16 < 128 ? 0x313133 : 0xe6e6e8) {
    setColor(accent, ink)
    setColor(surface, bg)
    setColor(checked, on)
    setColor(neutral, rail)
  }
  function update(f: Geometry, source: Source) {
    gl.uniform2f(size, f.width * (f.scaleX ?? 1), f.height * (f.scaleY ?? 1))
    gl.uniform4f(control, f.mode, f.lift, f.direction, f.fill)
    // Each shader branch supplies every uniform it reads, even on the
    // first frame after a handoff. Only the image lens samples a texture.
    if (f.mode === 0) {
      gl.uniform1f(light, f.light)
      gl.uniform4f(region, source.u, source.v, source.du, source.dv)
    } else {
      gl.uniform2f(extent, f.left, f.right)
      if (f.mode === 1) gl.uniform2f(tip, f.tip ?? 0, f.thin ?? 1)
      gl.uniform1f(focus, f.focus ?? 1)
    }
  }
  return { colors, update }
}

function resize(canvas: HTMLCanvasElement, f: Geometry, limits: Limits) {
  const scale = Math.min(Math.max(window.devicePixelRatio || 1, f.mode ? 1.6 : 1), limits.maxScale,
    Math.sqrt(limits.opticalPx / (f.width * f.height)))
  // Size once for the deployed shell, including fast stretches. Avoid
  // resizing backing stores while the optical surface is moving.
  const w = Math.floor((f.mode ? Math.max(62, f.width) : f.width) * scale)
  const h = Math.floor((f.mode ? Math.max(41, f.height) : f.height) * scale)
  // Reserve up to three back buffers, one RGBA texture and its staging bitmap.
  const bytes = w * h * 12 + textureSize.width * textureSize.height * 4 + limits.uploadKiB * 1024
  if (!(w >= 1 && h >= 1 && w * h <= limits.opticalPx && bytes <= limits.managedMiB * 1048576)) {
    throw new RangeError('Lens budget')
  }
  if (canvas.width === w && canvas.height === h) return false
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
  return true
}

export function openLens(limits: Limits, onLoss: () => void) {
  const canvas = document.createElement('canvas')
  const renderer = createRenderer(canvas, limits, onLoss)
  let closed = false
  return {
    ...renderer,
    release() { closed = true; renderer.release() },
    draw(frame: Frame, source: Source) {
      if (closed) return
      if (canvas.parentElement !== frame.element) frame.element.append(canvas)
      renderer.draw(frame,source)
    },
  }
}

export function createRenderer(canvas: HTMLCanvasElement, limits: Limits, onLoss: () => void) {
  canvas.setAttribute('aria-hidden', 'true')
  // The host sizes the lens. Keep its WebGL surface local while the
  // shell moves and changes transmission, including a mid-return handoff.
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;pointer-events:none;' +
    'contain:strict;will-change:transform,opacity'
  const gl = canvas.getContext('webgl2', {
    // Every fragment writes alpha 1. Let WebGL use its native RGBA surface
    // without having to emulate an alpha-less drawing buffer.
    alpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power'
  })
  if (!gl) throw new Error('WebGL2 unavailable')
  const loss = gl.getExtension('WEBGL_lose_context')
  try {
    const { program, triangle } = createProgram(gl)
    const map = bindTexture(gl, limits)
    const params = uniforms(gl, program)
    // Linking can leave the first draw to compile the platform pipeline.
    // Initialize the full switch surface while it is still detached.
    // The next frame can use the same backing without a viewport change.
    const first: Geometry = { width:36, height:24, mode:2, lift:1, direction:1, fill:0,
      left:-18, right:41, light:-.58 }
    resize(canvas,first,limits)
    params.update(first,{ u:0, v:0, du:1, dv:1 })
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.drawArrays(gl.TRIANGLES,0,3)
    gl.flush()
    let transmission = ''
    let released = false
    canvas.addEventListener('webglcontextlost', onLoss, { once: true })
    function draw(frame: Geometry, source: Source) {
      if (released || !gl || gl.isContextLost()) return
      if (resize(canvas, frame, limits)) gl.viewport(0, 0, canvas.width, canvas.height)
      // Track and switch use the same transmission as their CSS projection.
      const opacity = frame.mode === 0 ? '1' : 'var(--vq-rail-alpha,' + frame.lift + ')'
      if (transmission !== opacity) canvas.style.opacity = transmission = opacity
      params.update(frame, source)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
      // Queue lens work while the browser resolves the shell and rail.
      // A flush submits commands without waiting for a GPU readback.
      gl.flush()
    }
    function release() {
      if (released || !gl) return
      released = true
      canvas.removeEventListener('webglcontextlost', onLoss)
      canvas.remove()
      if (gl.isContextLost()) return
      gl.deleteBuffer(triangle)
      gl.deleteTexture(map.texture)
      gl.deleteProgram(program)
      loss?.loseContext()
    }
    return { draw, release, upload: map.upload, colors: params.colors, hide() { canvas.remove() } }
  } catch (error) {
    loss?.loseContext()
    throw error
  }
}
