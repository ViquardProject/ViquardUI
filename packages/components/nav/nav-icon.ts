import { escape } from '../../core/markup.js'

const paths = {
  back: 'M15.5 4.5 8 12l7.5 7.5',
  more: 'M4.8 12h.1m7.05 0h.1m7.05 0h.1',
  close: 'M5.5 5.5l13 13m0-13-13 13',
  heart: 'M12 20.8 4 13C-2 6 7 0 12 6 17 0 26 6 20 13Z',
  plus: 'M4 12h16M12 4v16',
  share: 'M4 10v10h16V10M12 15V2M7 7l5-5 5 5',
  search: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6',
  sidebar: 'M4 4h16q2 0 2 2v12q0 2-2 2H4q-2 0-2-2V6q0-2 2-2ZM9 4v16M5 8h1M5 12h1M5 16h1'
}

export interface NavIconOptions {
  /** Custom icons use an SVG path in a 24 × 24 view box. */
  icon: keyof typeof paths | { path: string }
  label: string
  /** ID of a menu bound using menu(). */
  menu?: string
  controls?: string
  expanded?: boolean
  pressed?: boolean
  disabled?: boolean
  hidden?: boolean
  /** Optional data-* attribute name, without the prefix. */
  marker?: string
}

/** Use style.css and bindSpecular on the containing region for interactive glass.
 * The caller owns activation, including updates to the pressed or expanded state. */
export function navIconMarkup(options: NavIconOptions) {
  const { icon, label, pressed, menu, marker } = options
  const path = typeof icon === 'string' ? paths[icon] : icon.path
  if (!label?.trim() || typeof path !== 'string' || !path.trim()) throw new RangeError('Missing icon or label')
  if (marker && !/^[a-z][a-z0-9-]*$/.test(marker)) throw new RangeError('Invalid button marker')
  const controls = menu ?? options.controls
  const expanded = options.expanded ?? (menu ? false : undefined)
  const attrs = [
    menu && 'aria-haspopup="menu"',
    controls && `aria-controls="${escape(controls)}"`,
    expanded !== undefined && `aria-expanded="${expanded === true}"`,
    pressed !== undefined && `aria-pressed="${pressed === true}"`,
    marker && 'data-' + marker, options.hidden && 'hidden', options.disabled && 'disabled'
  ].filter(Boolean).join(' ')
  const stroke = icon === 'more' ? 3.7 : icon === 'back' ? 2.4 : 2
  const name = typeof icon === 'string' ? icon : 'custom'
  return `<button type="button" class="vq-btn vq-nav-icon" data-vq-icon="${name}" aria-label="${escape(label)}" ${attrs}>
    <svg aria-hidden="true" focusable="false" width="22" height="22" viewBox="0 0 24 24"
      fill="none" stroke="currentColor" stroke-width="${stroke}" stroke-linecap="round" stroke-linejoin="round">
      <path d="${escape(path)}"/></svg></button>`
}
