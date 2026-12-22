import { motionAllowed } from './preferences.js'

/** Capture only the moving rows, mutate once, then flush the inverted positions as a group. */
export function moveRows(rows: HTMLElement[], change: () => void, foreground?: HTMLElement) {
  if (!rows.length || rows.length > 8 || !motionAllowed()) return change()
  const before = rows.map(row => row.getBoundingClientRect().top)
  for (const row of rows) row.setAttribute('data-placing',row === foreground ? 'front' : '')
  change()
  const offsets = rows.map((row,i) => before[i]! - row.getBoundingClientRect().top)
  rows.forEach((row,i) => row.style.setProperty('--vq-row-shift', offsets[i] + 'px'))
  void rows[0]!.offsetHeight
  for (const row of rows) {
    row.removeAttribute('data-placing')
    row.style.removeProperty('--vq-row-shift')
  }
}
