import { requestFrame, cancelFrame } from '../../dom/scheduler.js'
import { glassAllowed, interruption, motionAllowed, reduced } from '../../dom/preferences.js'
import { clamp, intent } from '../../core/adjust.js'
import { edgePull } from '../../core/elastic.js'
import { listen } from './data-events.js'

interface Pages {
  nav: HTMLElement
  previous: HTMLAnchorElement
  next: HTMLAnchorElement
  links: HTMLAnchorElement[]
  hashPrefix: string
  viewport?: HTMLElement
  show: (page: number) => void
}

function setLink(link: HTMLAnchorElement, target: string | undefined): void {
  if (target) {
    link.href = target
    link.removeAttribute('role')
  } else {
    link.removeAttribute('href')
    link.setAttribute('role', 'link')
  }
  link.setAttribute('aria-disabled', String(!target))
  link.tabIndex = target ? 0 : -1
}

// 预览只更新可见位置与点色。URL、读屏状态和宿主回调在松手时一起提交。
function presentation({ nav, viewport, links }: Pages) {
  const marker = nav.querySelector<HTMLElement>('.vq-page-mark')
  const strip = viewport?.querySelector<HTMLElement>('.vq-page-strip')
  let active = -1
  let lastPoint: number | undefined
  let lastContent: number | undefined
  function paint(position: number, content = position) {
    const index = clamp(Math.round(position), 0, links.length - 1)
    if (active !== index) {
      links[active]?.removeAttribute('data-page-on')
      links[index]?.setAttribute('data-page-on', '')
      active = index
    }
    if (lastPoint !== position) marker?.style.setProperty('--vq-page', String(position))
    if (lastContent !== content) strip?.style.setProperty('--vq-page', String(content))
    lastPoint = position
    lastContent = content
  }
  function track(on: boolean, content = false) {
    // WebKit 快速取消再抓取时，旧的归位过渡可能继续覆盖新坐标。
    // 仅在横向锁定的一刻终止本控件的位移，后续帧无需读取动画或布局。
    if (on) for (const animation of strip?.getAnimations?.() ?? []) {
      if ('transitionProperty' in animation && animation.transitionProperty === 'transform') animation.cancel()
    }
    nav.toggleAttribute('data-tracking', on)
    nav.toggleAttribute('data-panning', on && content)
    strip?.toggleAttribute('data-tracking', on)
  }
  return { paint, track, strip }
}

interface Controller extends ReturnType<typeof presentation> {
  current: () => number
  commit: (index: number, focus: boolean) => void
}

/** 保留具名链接与浏览器导航。带 vq-page-control 的点式分页增加触摸擦动。 */
export function bindPager(config: Pages, signal: AbortSignal): void {
  const { nav, previous, next, links, hashPrefix, show } = config
  if (!links.length || signal.aborted) return
  let current = -1
  const view = presentation(config)
  const href = (index: number) => '#' + hashPrefix + (index + 1)
  const index = () => links.findIndex((_, i) => location.hash === href(i))
  links.forEach((link, i) => {
    link.href = href(i)
    if (nav.classList.contains('vq-page-control')) {
      link.style.setProperty('--vq-dot-offset', String(i - (links.length - 1) / 2))
    }
  })
  function render(page: number, focus: boolean) {
    view.paint(page)
    if (page === current) {
      if (focus && nav.contains(document.activeElement)) links[page]?.focus()
      return
    }
    current = page
    links.forEach((link, i) => {
      if (i === page) link.setAttribute('aria-current', 'page')
      else link.removeAttribute('aria-current')
    })
    setLink(previous, links[page - 1]?.hash)
    setLink(next, links[page + 1]?.hash)
    show(page + 1)
    if (focus) links[page]?.focus()
  }
  function commit(page: number, focus: boolean) {
    if (!links[page]) return
    if (page !== current) location.hash = href(page)
    render(page, focus)
  }
  const control = { ...view, current: () => current, commit }
  const cancel = navigation(config, control, signal)
  listen(signal, window, 'hashchange', () => {
    const target = index()
    if (target === current) return
    cancel()
    render(Math.max(0, target), target >= 0 || nav.contains(document.activeElement))
  })
  const first = index()
  render(Math.max(0, first), first >= 0)
}

function modified(event: MouseEvent | KeyboardEvent) {
  return event.ctrlKey || event.shiftKey || event.metaKey || event.altKey
}

// Only move the printed dots and their glass. Keep the hit targets, page
// coordinates and content in place even while the lens passes through home.
function dotPull(nav: HTMLElement, signal: AbortSignal) {
  const edge = edgePull()
  const watch = interruption(reset, glassAllowed)
  let frame: number | undefined
  function reset() {
    if (frame !== undefined) cancelFrame(frame)
    frame = undefined
    edge.tick(0, true)
    watch.disconnect()
    nav.style.removeProperty('--vq-page-pull')
    nav.style.removeProperty('--vq-page-strain')
  }
  signal.addEventListener('abort', reset, { once: true })
  function draw(now: number) {
    frame = undefined
    const offset = edge.tick(now)
    if (!edge.busy() && !offset) return reset()
    nav.style.setProperty('--vq-page-pull', offset + 'px')
    nav.style.setProperty('--vq-page-strain', String(edge.strain()))
    if (edge.busy()) frame = requestFrame(draw)
  }
  return (distance?: number) => {
    if (signal.aborted || !glassAllowed()) return
    edge.set(distance, 15, performance.now())
    if (edge.busy() && frame === undefined) {
      watch.start()
      frame = requestFrame(draw)
    }
  }
}

// 实录中 133 ms 轻点仍翻页，150 ms 停住已进入连续模式。
// 计时器只负责触摸长按的反馈，鼠标仍能按住后点击确定。
function dotHold(nav: HTMLElement, touch: boolean) {
  const show = () => nav.setAttribute('data-holding', '')
  const timer = touch ? window.setTimeout(show, 145) : undefined
  if (!touch) show()
  return () => {
    window.clearTimeout(timer)
    const held = touch && nav.hasAttribute('data-holding')
    nav.removeAttribute('data-holding')
    return held
  }
}

function navigation(config: Pages, view: Controller, signal: AbortSignal) {
  const { nav, viewport, links } = config
  const dots = nav.classList.contains('vq-page-control')
  const pull = dots ? dotPull(nav, signal) : undefined
  const direction = () => getComputedStyle(nav).direction === 'rtl' ? -1 : 1
  let touchTarget: number | undefined
  let suppress = false
  let cancel: (() => void) | undefined
  function down(event: PointerEvent) {
    if (!event.isPrimary || event.button || modified(event) || cancel) return
    suppress = false
    touchTarget = undefined
    if (event.target instanceof Element && event.target.closest('.vq-page-edge')) return
    const area = event.currentTarget === nav ? nav : viewport!
    const gesture = projection(config, view, event, area, direction(), area === nav ? pull : undefined)
    touchTarget = event.pointerType === 'touch' ? gesture?.tap : undefined
    if (!gesture) return
    const stop = area === nav ? dotHold(nav, touchTarget !== undefined) : undefined
    cancel = follow(event, area, gesture, (dragged, end) => {
      cancel = undefined
      const held = stop?.()
      suppress = dragged || !end || Boolean(held)
      if (dragged || gesture.caught) gesture.finish(dragged ? end : undefined)
    })
  }
  if (dots) {
    listen(signal, nav, 'pointerdown', down)
    if (viewport) listen(signal, viewport, 'pointerdown', down)
    signal.addEventListener('abort', () => cancel?.(), { once: true })
  }
  listen(signal, nav, 'click', event => {
    if (event.defaultPrevented || event.button || modified(event)) return
    if (event.detail && suppress) return event.preventDefault()
    if (!(event.target instanceof Element)) return
    const link = event.target.closest('a')
    const current = view.current()
    let target = links.findIndex(a => a.hash === link?.hash)
    if (!link && dots && event.detail) {
      const rect = nav.getBoundingClientRect()
      target = current + direction() * Math.sign(event.clientX - rect.left - rect.width / 2)
    }
    if (event.detail && touchTarget !== undefined) target = touchTarget
    if (!links[target]) return
    event.preventDefault()
    view.commit(target, !(event.detail && touchTarget !== undefined))
  })
  listen(signal, nav, 'keydown', event => {
    if (event.defaultPrevented || modified(event) || event.isComposing) return
    let target = view.current()
    if (event.key === 'Home') target = 0
    else if (event.key === 'End') target = links.length - 1
    else if (event.key === 'ArrowLeft') target -= direction()
    else if (event.key === 'ArrowRight') target += direction()
    else return
    event.preventDefault()
    cancel?.()
    view.commit(target, true)
  })
  return () => cancel?.()
}

// 在按下时读取一次尺寸与正文正在显示的位置，快速反拖沿当前画面接续。
function projection(config: Pages, view: Controller, down: PointerEvent, area: HTMLElement,
  sign: number, pull?: ReturnType<typeof dotPull>) {
  const { nav, links } = config
  const points = nav === area
  const rect = (points ? links[0]! : area).getBoundingClientRect()
  const width = rect.width
  if (!width) return
  const last = links.length - 1
  const current = view.current()
  const origin = !points && view.strip ? sign * (rect.x - view.strip.getBoundingClientRect().x) / width : current
  const side = sign * (down.clientX - rect.left - width / 2) / width - current
  const touch = down.pointerType === 'touch'
  function position(x: number, preview = false) {
    const raw = points
      ? sign * (x - rect.left - width / 2) / width
      : origin + sign * (down.clientX - x) / width
    const bounded = clamp(raw, 0, last)
    if (!motionAllowed()) return bounded
    const excess = raw - bounded
    if (preview) pull?.(sign * excess * width)
    return points ? bounded : bounded + .085 * excess / (.28 + Math.abs(excess))
  }
  const velocity = releaseSpeed(down)
  // Pin the painted offset before pointer slop. A tap resumes the return.
  const caught = !points && Math.abs(origin-current) > .001 && motionAllowed(true)
  function start() {
    view.track(true,!points)
    if (!points) view.paint(origin)
  }
  if (caught) start()
  return {
    caught,
    tap: points ? clamp(current + (Math.abs(side) < .25 ? 0 : Math.sign(side)), 0, last) : undefined,
    sample: points ? undefined : velocity,
    start,
    draw(x: number) {
      const raw = position(x, true)
      const progress = reduced() ? Math.round(raw) : raw
      view.paint(progress, points && !touch ? clamp(Math.round(progress), 0, last) : progress)
    },
    finish(end?: PointerEvent) {
      view.track(false)
      pull?.()
      if (!end) return view.paint(current)
      const value = position(end.clientX)
      const page = points ? Math.round(value) : swipePage(current, value,
        sign * (down.clientX - end.clientX), sign * velocity(end))
      view.commit(clamp(page, 0, last), down.pointerType !== 'touch' && (points || nav.contains(document.activeElement)))
    },
  }
}

// 停住后松手不带走早期的速度，回拉也能在抬起前取消短促的甩动。
function releaseSpeed(down: PointerEvent) {
  let previous = down
  let speed = 0
  return (sample: PointerEvent) => {
    const elapsed = Math.max(1, sample.timeStamp - previous.timeStamp)
    if (elapsed > 80) speed = 0
    if (sample.clientX !== previous.clientX) {
      const instant = (previous.clientX - sample.clientX) / elapsed
      speed = instant * speed > 0 ? .55 * instant + .45 * speed : instant
      previous = sample
    }
    return speed
  }
}

function swipePage(current: number, value: number, distance: number, speed: number) {
  if (Math.abs(distance) >= 16 && Math.abs(speed) > .45) {
    return speed * distance < 0 ? current : current + Math.sign(distance)
  }
  return Math.abs(value - current) > .33 ? current + Math.sign(value - current) : current
}

// 横向锁定后才捕获。位移直接跟随最新坐标，最终位置永远取抬起事件。
function follow(
  down: PointerEvent, area: HTMLElement,
  gesture: NonNullable<ReturnType<typeof projection>>,
  done: (dragged: boolean, end?: PointerEvent) => void,
) {
  const id = down.pointerId
  const scope = new AbortController()
  const { signal } = scope
  let locked = false
  let latest = down.clientX
  function finish(end?: PointerEvent) {
    if (signal.aborted) return
    scope.abort()
    if (area.hasPointerCapture?.(id)) area.releasePointerCapture(id)
    done(locked, end)
  }
  function sample(event: PointerEvent) {
    if (event.pointerId !== id) return
    latest = event.clientX
    if (!locked) {
      const axis = intent(latest - down.clientX, event.clientY - down.clientY, down.pointerType === 'touch')
      if (axis === 'cancel') return finish()
      if (axis === 'drag') {
        if (event.type !== 'pointerup' && area.setPointerCapture) {
          try { area.setPointerCapture(id) } catch { return finish() }
        }
        locked = true
        gesture.start()
      }
    }
    if (event.type === 'pointerup') return finish(event)
    gesture.sample?.(event)
    if (locked) gesture.draw(latest)
  }
  const cancel = () => finish()
  listen(signal, document, 'pointermove', sample)
  listen(signal, document, 'pointerup', sample)
  listen(signal, document, 'pointercancel', event => { if (event.pointerId === id) cancel() })
  listen(signal, area, 'lostpointercapture', event => {
    if (event.pointerId === id && event.target === area) cancel()
  })
  listen(signal, document, 'keydown', event => { if (event.key === 'Escape' || event.key === 'Tab') cancel() })
  listen(signal, document, 'visibilitychange', cancel)
  for (const type of ['blur', 'resize', 'scroll', 'pagehide'] as const) listen(signal, window, type, cancel)
  return cancel
}
