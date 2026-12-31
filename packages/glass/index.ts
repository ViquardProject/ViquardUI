import { fragment, vertex } from './shader.js'

import type { Limits, Geometry, Source } from '../core/optics.js'
export type { Limits } from '../core/optics.js'
export interface Frame extends Geometry { element: HTMLElement }

export const textureSize = { width: 1536, height: 800 } as const
// Six mip levels filter grazing rays and provide the reading material. The
// geometric sum 4/3 bounds their storage, including the base level.
const textureBytes = Math.ceil(textureSize.width * textureSize.height * 4 * 4/3)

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
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
  if (textureBytes + limits.uploadKiB * 1024 > limits.managedMiB * 1048576) throw new RangeError('Texture budget')
  gl.texStorage2D(target, 6, gl.SRGB8_ALPHA8, textureSize.width, textureSize.height)
  function upload(strip: HTMLCanvasElement, y: number) {
    const { width, height } = strip
    if (width * height * 4 > limits.uploadKiB * 1024 || width !== textureSize.width ||
      !height || y < 0 || y + height > textureSize.height) throw new RangeError('Source budget')
    gl.texSubImage2D(target, 0, 0, y, gl.RGBA, gl.UNSIGNED_BYTE, strip)
    if (y + height === textureSize.height) gl.generateMipmap(target)
    if (gl.getError() !== gl.NO_ERROR) throw new Error('Texture upload failed')
  }
  return { texture, upload }
}

function uniforms(gl: WebGL2RenderingContext, program: WebGLProgram) {
  const location = (key: string) => gl.getUniformLocation(program, key)
  const size = location('size'), region = location('region'), light = location('light')
  const tip = location('tipOffset'), daylight = location('daylight')
  const strain = location('strain'), diffusion = location('diffusion'), contact = location('contact')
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
    gl.uniform2f(extent, f.left, f.right)
    gl.uniform2f(tip, f.tip ?? 0, f.thin ?? 1)
    gl.uniform4f(control, f.mode, f.lift, f.direction, f.fill)
    gl.uniform1f(light, f.light)
    gl.uniform1f(daylight, document.documentElement.dataset.theme === 'dark' ? 0 : 1)
    gl.uniform3f(strain, f.strain?.[0] ?? f.scaleX ?? 1, f.strain?.[1] ?? 0, f.strain?.[2] ?? f.scaleY ?? 1)
    if (!f.mode) gl.uniform1f(diffusion, f.diffusion ?? 0)
    gl.uniform2f(contact, f.contact?.[0] ?? 0,f.contact?.[1] ?? 0)
    gl.uniform1f(focus, f.focus ?? 1)
    gl.uniform4f(region, source.u, source.v, source.du, source.dv)
  }
  return { colors, update }
}

// Keep this secondary, already cropped field within one upload. Its colour
// changes with the theme, its screen registration changes with the control.
const backingBytes = 320 * 160 * 4
function ambient(gl: WebGL2RenderingContext, program: WebGLProgram, limits: Limits) {
  const region = gl.getUniformLocation(program,'paperRegion')
  gl.uniform1i(gl.getUniformLocation(program,'paperImage'),1)
  const texture = gl.createTexture()
  let previous: HTMLCanvasElement | undefined
  if (!texture || backingBytes > limits.uploadKiB * 1024) throw new Error('Invalid backdrop allocation')
  gl.activeTexture(gl.TEXTURE1)
  gl.bindTexture(gl.TEXTURE_2D,texture)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE)
  gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE)
  gl.texStorage2D(gl.TEXTURE_2D,1,gl.RGBA8,320,160)
  gl.activeTexture(gl.TEXTURE0)
  function backing(image?: HTMLCanvasElement, r?: Source) {
    if (!image || !r || image.width !== 320 || image.height !== 160) {
      gl.uniform4f(region,0,0,0,0)
      return
    }
    if (previous !== image) {
      gl.activeTexture(gl.TEXTURE1)
      gl.texSubImage2D(gl.TEXTURE_2D,0,0,0,gl.RGBA,gl.UNSIGNED_BYTE,image)
      gl.activeTexture(gl.TEXTURE0)
      previous = image
    }
    gl.uniform4f(region,r.u,r.v,r.du,r.dv)
  }
  return {texture,backing}
}

function resize(canvas: HTMLCanvasElement, f: Geometry, limits: Limits) {
  const scale = Math.min(Math.max(window.devicePixelRatio || 1, f.mode ? 1.6 : 1), limits.maxScale,
    Math.sqrt(limits.opticalPx / (f.width * f.height)))
  // Size once for the deployed shell, including fast stretches. Avoid
  // resizing backing stores while the optical surface is moving.
  // Segment widths can interpolate during a crossing. Keep one backing size.
  const w = Math.floor((f.mode === 3 ? Math.min(320,Math.max(144,Math.ceil(f.width / 112)*144)) : f.mode ? Math.max(62, f.width) : f.width) * scale)
  const h = Math.floor((f.mode === 3 ? 56 : f.mode ? Math.max(41, f.height) : f.height) * scale)
  // Reserve up to three back buffers, one RGBA texture and its staging bitmap.
  const bytes = w * h * 12 + textureBytes + backingBytes + limits.uploadKiB * 1024
  if (!(w >= 1 && h >= 1 && w * h <= limits.opticalPx && bytes <= limits.managedMiB * 1048576)) {
    throw new RangeError('Lens budget')
  }
  if (canvas.width !== w) canvas.width = w
  if (canvas.height !== h) canvas.height = h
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
  canvas.style.cssText = 'position:absolute;inset:0;width:100%;height:100%;border-radius:inherit;pointer-events:none'
  // With a discardable buffer, WebKitGTK and WPE can present the previous
  // frame until the next draw. A stationary lens has no next draw. Keep
  // its final pixels on those ports without a second draw or an idle loop.
  const preserveDrawingBuffer = navigator.platform.startsWith('Linux') && navigator.vendor.startsWith('Apple')
  const gl = canvas.getContext('webgl2', {
    alpha: false, antialias: false, depth: false, stencil: false, powerPreference: 'low-power', preserveDrawingBuffer
  })
  if (!gl) throw new Error('WebGL2 unavailable')
  const loss = gl.getExtension('WEBGL_lose_context')
  try {
    const { program, triangle } = createProgram(gl)
    const map = bindTexture(gl, limits)
    const params = uniforms(gl, program)
    const paper = ambient(gl,program,limits)
    let released = false
    canvas.addEventListener('webglcontextlost', onLoss, { once: true })
    function draw(frame: Geometry, source: Source) {
      if (released || !gl || gl.isContextLost()) return
      resize(canvas, frame, limits)
      // Track and switch use the same transmission as their CSS projection.
      canvas.style.opacity = frame.mode === 0 ? '1' : 'var(--vq-rail-alpha,' + frame.lift + ')'
      gl.viewport(0, 0, canvas.width, canvas.height)
      params.update(frame, source)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    function release() {
      if (released || !gl) return
      released = true
      canvas.removeEventListener('webglcontextlost', onLoss)
      canvas.remove()
      if (gl.isContextLost()) return
      gl.deleteBuffer(triangle)
      gl.deleteTexture(map.texture)
      gl.deleteTexture(paper.texture)
      gl.deleteProgram(program)
      loss?.loseContext()
    }
    return { draw, release, backing: paper.backing, upload: map.upload, colors: params.colors, hide() { canvas.remove() } }
  } catch (error) {
    loss?.loseContext()
    throw error
  }
}
