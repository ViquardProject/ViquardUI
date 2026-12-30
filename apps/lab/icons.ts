const paths: Record<string, string> = {
  selected: 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3.5 3.5L17 9',
  spacing: 'M3 9h18M3 15h18M9 2l3 3 3-3M9 22l3-3 3 3',
  slides: 'M3 4h18v13H3zM12 17v4M8 21h8M10 8l4 2.5-4 2.5z',
  drop: 'M12 2C10 6 4.5 10 4.5 15a7.5 7.5 0 0 0 15 0C19.5 10 14 6 12 2ZM8 15q0 3 3 3.5',
  grid: 'M3 3h7v7H3z M14 3h7v7h-7z M3 14h7v7H3z M14 14h7v7h-7z',
  layers: 'm12 3 10 5-10 5L2 8z M2 12l10 5 10-5 M2 16l10 5 10-5',
  sliders: 'M3 7h5m4 0h9M3 17h10m4 0h4M8 7a2 2 0 1 0 4 0 2 2 0 1 0-4 0M13 17a2 2 0 1 0 4 0 2 2 0 1 0-4 0',
  navigation: 'M21 3 3 10l8 3 3 8z',
  popup: 'M3 5h18v13H3z M7 9h6m-6 5h10',
  table: 'M3 4h18v16H3z M3 10h18M3 15h18M10 10v10',
  list: 'M3 6h1m4 0h13M3 12h1m4 0h13M3 18h1m4 0h13',
  moon: 'M20.7 14A9 9 0 0 1 10 3.3 9 9 0 1 0 20.7 14Z',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M7 12a5 5 0 1 0 10 0 5 5 0 1 0-10 0',
  image: 'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM3 17l6-6 5 5 2-2 5 5 M14 8a1.5 1.5 0 1 0 3 0 1.5 1.5 0 1 0-3 0',
  move: 'M12 2v20M9 5l3-3 3 3m0 14-3 3-3-3M2 12h20M5 9l-3 3 3 3m14-6 3 3-3 3',
  home: 'M3 10 12 3l9 7v10h-6v-7H9v7H3z',
  search: 'M3 10a7 7 0 1 0 14 0 7 7 0 1 0-14 0M15 15l6 6',
  heart: 'M12 21 4 13C-2 6 7 0 12 6 17 0 26 6 20 13z',
  user: 'M8 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0M4 21c0-9 16-9 16 0',
  'arrow-left': 'M21 12H3m8-8-8 8 8 8',
  'arrow-right': 'M3 12h18m-8-8 8 8-8 8',
  'chevron-right': 'm9 6 6 6-6 6',
  'chevron-left': 'm15 6-6 6 6 6',
  'chevron-down': 'm6 9 6 6 6-6',
  'chevron-up': 'm6 15 6-6 6 6',
  more: 'M5 12h.3m6.6 0h.3m6.6 0h.3',
  edit: 'M4 20l1-5L17 3l4 4L9 19zM14 6l4 4',
  share: 'M4 10v10h16V10M12 15V2M7 7l5-5 5 5',
  check: 'm4 12 5 5L20 6',
  x: 'm6 6 12 12M18 6 6 18',
  menu: 'M3 6h18M3 12h18M3 18h18',
  folder: 'M3 5h7l2 2h9v12H3z',
  file: 'M5 2h9l5 5v15H5zM14 2v6h5M8 13h8m-8 4h5',
  music: 'M8 17V6l12-3v12M8 17a3 3 0 1 0-6 0 3 3 0 1 0 6 0M20 15a3 3 0 1 0-6 0 3 3 0 1 0 6 0',
  play: 'M7 4v16l13-8z',
  pause: 'M8 5v14m8-14v14',
  plus: 'M4 12h16M12 4v16',
  minus: 'M4 12h16',
  copy: 'M9 9h12v12H9zM5 15H3V3h12v2',
  star: 'm12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  info: 'M3 12a9 9 0 1 0 18 0 9 9 0 1 0-18 0M12 8v.1M12 12v4',
  trash: 'M3 6h18M9 6V3h6v3M6 6l1 15h10l1-15M10 10v7m4-7v7',
  volume: 'M3 9h4l5-5v16l-5-5H3zM16 8q4 4 0 8M19 5q6 7 0 14',
  clock: 'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0M12 6v6l4 2',
  calendar: 'M3 5h18v16H3zM7 3v4m10-4v4M3 10h18M8 15h.2m4 0h.2',
  eye: 'M2 12Q12-3 22 12 12 27 2 12ZM9 12a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  'eye-off': 'M3 3l18 18M5 7l-3 5q6 9 14 6M10 5q7-2 12 7l-3 4',
  upload: 'M3 15v5h18v-5M12 15V3M7 8l5-5 5 5',
  rotate: 'M4 10a8 8 0 1 1 1 7M4 4v6h6',
  grip: 'M9 6h.1m6 0h.1M9 12h.1m6 0h.1M9 18h.1m6 0h.1',
  bold: 'M6 4h7a4 4 0 0 1 0 8H6zm0 8h8a4 4 0 0 1 0 8H6z',
  italic: 'M10 4h8M6 20h8M14 4l-4 16',
  underline: 'M6 4v6a6 6 0 0 0 12 0V4M4 21h16',
  undo: 'M3 11h11q7 0 7 8M9 5l-6 6 6 6',
  'wifi-off': 'M3 3l18 18M2 9l3-2m5-2q6-2 12 4M5 13q2-2 5-2m7 0 2 2M8 17q4-3 8 0m-4 3h.1'
}

// Paired paths for the album bar. The filled state keeps the doorway clear
// and closes the shoulder contour instead of filling an open stroke.
const album: Record<string, [string, string?]> = {
  home: [
    'M1.3 11.3 11 3.1q1-1 2 0l9.7 8.2M4.4 8.8v11Q4.4 22 6.5 22H9.9v-6.5h4.2V22h3.4q2.1 0 2.1-2.2v-11M18.9 7.8V4.9',
    'M.7 10.7 10.8 2.2q1.2-1 2.4 0l5 4.2V4.6h2.3v3.7l2.8 2.4q1.2 1.2-.9 1.6L12 3.6 1.8 12.3Q-.4 12.3.7 10.7ZM3.4 12 12 5l8.6 7v8.6q0 1.8-1.8 1.8H5.2q-1.8 0-1.8-1.8zM9.4 20.7h5.2v-5.4q0-1-1-1h-3.2q-1 0-1 1z',
  ],
  heart: [
    'M12 20.8C9.4 19.3 3.1 14.1 3.1 9.2 3.1 3.7 9.1 2.2 12 6.6 14.9 2.2 20.9 3.7 20.9 9.2 20.9 14.1 14.6 19.3 12 20.8Z',
    'M12 21.3C10.4 21.3 2.2 14.7 2.2 9.1 2.2 3 9 1.2 12 5.7 15 1.2 21.8 3 21.8 9.1 21.8 14.7 13.6 21.3 12 21.3Z',
  ],
  user: [
    'M8.6 7.5a3.4 3.8 0 1 0 6.8 0 3.4 3.8 0 1 0-6.8 0M4.3 19.4c.6-7.3 14.8-7.3 15.4 0q0 1-1 1H5.3q-1 0-1-1Z',
    'M7.9 7.4a4.1 4.5 0 1 0 8.2 0 4.1 4.5 0 1 0-8.2 0M3.55 19.8C4 11 20 11 20.45 19.8q0 1.4-1.6 1.4H5.15q-1.6 0-1.6-1.4Z',
  ],
  search: ['M3.4 10.3a6.9 6.9 0 1 0 13.8 0 6.9 6.9 0 1 0-13.8 0M15.3 15.4l5.3 5.4-.5.5-5.3-5.4'],
}

export function albumIcon(name: string) {
  const [outline, solid] = album[name]!
  const alternate = solid ? `<path data-vq-filled d="${solid}"/>` : ''
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="28" height="28" fill="none"
    stroke="currentColor" stroke-width="1.62" stroke-linecap="round" stroke-linejoin="round"><path d="${outline}"/>${alternate}</svg>`
}

/** The paired play triangles share one optical centre on both player sizes. */
export function skipIcon() {
  return '<span class="vq-media-skip" aria-hidden="true">' + glyph('play-fill',17).repeat(2) + '</span>'
}

/** Licensed local subset. One shared symbol definition per glyph. */
export function glyph(name: string, size = 20): string {
  return `<svg width="${size}" height="${size}" fill="currentColor" aria-hidden="true"><use href="#ph-${name}"/></svg>`
}

export function icon(name: string, size = 20): string {
  const key = name.replace(/[A-Z]/g, c => '-' + c.toLowerCase())
  const weight = ['more', 'grip'].includes(key) ? 3 : 1.85
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none"
    stroke="currentColor" stroke-width="${weight}" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[key] ?? paths.info}"/></svg>`
}
