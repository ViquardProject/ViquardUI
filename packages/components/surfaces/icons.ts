const shapes = {
  up: 'M5 15l7-7 7 7', down: 'M5 9l7 7 7-7',
  left:'M15 5l-7 7 7 7', right:'M9 5l7 7-7 7',
  check:'M4 13l5 5L20 6', close:'M5 5l14 14M5 19L19 5',
  expand:'M4 10V4h6m4 0h6v6M4 14v6h6m4 0h6v-6',
  fit:'M3 8V5h3m12 0h3v3m0 8v3h-3m-12 0H3v-3M8 9h8v6H8z',
  plus:'M4 12h16M12 4v16', minus:'M4 12h16',
  map:'M3 5l6-2 6 2 6-2v16l-6 2-6-2-6 2zM9 3v16m6-14v16',
  pin:'M12 22S4.5 14 4.5 9a7.5 7.5 0 0 1 15 0c0 5-7.5 13-7.5 13zM15 9a3 3 0 1 1-6 0 3 3 0 0 1 6 0z',
  route:'M5 17a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM19 2a2.5 2.5 0 1 1 0 5 2.5 2.5 0 0 1 0-5zM5 17v-2a3 3 0 0 1 3-3h8a3 3 0 0 0 3-3V7',
  command:'M9 9V6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z',
  search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0zM15 15l6 6',
  copy:'M10 8h9q2 0 2 2v9q0 2-2 2h-9q-2 0-2-2v-9q0-2 2-2zM4 15q-1 0-1-2V5q0-2 2-2h8q2 0 2 1',
  share:'M8 6l4-4 4 4m-4-4v13M7 10H4v11h16V10h-3',
  save:'M5 21V5q0-2 2-2h10q2 0 2 2v16l-7-5z',
  download:'M6 10l6 6 6-6m-6 6V3M4 17v4h16v-4',
  photo:'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2zM3 16l6-6 7 7m-3-3 3-3 5 5M16 8h.1',
  folder:'M3 7V5q0-1 1-1h6l2 2h8q1 0 1 1v12q0 1-1 1H4q-1 0-1-1zM3 10h18',
  edit:'M4 16L16 4q1-1 2 0l2 2q1 1 0 2L8 20l-5 1zM14 6l4 4',
  trash:'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7',
  bell:'M5 10a7 7 0 0 1 14 0v5l2 3H3l2-3zM10 21q2 2 4 0',
  person:'M16 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0zM4 21q0-6 8-6t8 6',
  heart:'M12 21Q2 14 2 8a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3q0 6-10 13z',
  star:'M12 2l3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z',
  panel:'M4 4h16q1 0 1 1v14q0 1-1 1H4q-1 0-1-1V5q0-1 1-1zM14 4v16M17 9h1m-1 4h1',
  more:'M4 12a1 1 0 1 1 2 0 1 1 0 1 1-2 0m7 0a1 1 0 1 1 2 0 1 1 0 1 1-2 0m7 0a1 1 0 1 1 2 0 1 1 0 1 1-2 0',
  plane:'M21 3L3 11l7 3 3 7zM10 14L21 3',
  time:'M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0zM12 7v5l4 2'
}
export type SurfaceIcon = keyof typeof shapes
export function mark(name: SurfaceIcon = 'check', size = 20) {
  const path = Object.prototype.hasOwnProperty.call(shapes,name) ? shapes[name] : shapes.check
  return `<svg aria-hidden="true" viewBox="0 0 24 24" width="${size}" height="${size}" fill="none"
    stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${path}"/></svg>`
}
