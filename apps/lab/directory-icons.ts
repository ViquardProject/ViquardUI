import { icon } from './icons.js'

// Simple outlines keep the 37 navigation links distinguishable at a glance.
const paths: Record<string,string> = {
  C75: 'M3 3h10l9 9-10 10-9-9zM9 7a2 2 0 1 0 0 4 2 2 0 1 0 0-4',
  C76: 'M8 12h8M8 12a3 3 0 1 0-6 0 3 3 0 0 0 6 0Zm14 0a3 3 0 1 0-6 0 3 3 0 0 0 6 0Z',
  C01: 'M9 15H7a5 5 0 0 1 0-10h10a5 5 0 0 1 4.5 7.2M12 10l1.8 10 2.5-3 3.2 3.2 1.6-1.6-3.2-3.2 3.2-1.8Z',
  C02: 'M3 4h9l9 9-8 8-10-10ZM8 8h.1',
  C03: 'M8 6h8a6 6 0 1 1 0 12H8A6 6 0 0 1 8 6Zm8 3a3 3 0 1 0 0 6 3 3 0 1 0 0-6',
  C04: 'M2 12h9m6 0h5m-11 0a3 3 0 1 0 6 0 3 3 0 1 0-6 0',
  C05: 'M2 12h2m5 0h6m5 0h2M4 12a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0m11 0a2.5 2.5 0 1 0 5 0 2.5 2.5 0 1 0-5 0',
  C06: 'M5 5h14q3 0 3 3v8q0 3-3 3H5q-3 0-3-3V8q0-3 3-3ZM5 12h4m6 0h4m-2-2v4M12 8v8',
  C07: 'M7 3h10q4 0 4 4v10q0 4-4 4H7q-4 0-4-4V7q0-4 4-4Zm0 9 3.5 3.5 6.5-7',
  C08: 'M7 6h10a6 6 0 0 1 0 12H7A6 6 0 0 1 7 6Zm2 0v12m6-12v12',
  C09: 'M3 9V6q0-2 2-2h5q2 0 2 2v3m3-3h4q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V9h18',
  C10: 'M5 5h14q2 0 2 2v10q0 2-2 2H5q-2 0-2-2V7q0-2 2-2ZM3 13h18M8 16h.1m4 0h.1m4 0h.1',
  C11: 'M3 6h18M4 15h2m4-3 3 3-3 3m7-3h4',
  C12: 'M4 7h16q2 0 2 2v6q0 2-2 2H4q-2 0-2-2V9q0-2 2-2Zm3 5h.1m5 0h.1m5 0h.1',
  C13: 'M5 4h14q2 0 2 2v12q0 2-2 2H5q-2 0-2-2V6q0-2 2-2Zm4 0v16',
  C18: 'M5 4h14M7 8h10M7 12h8M7 16h10M5 20h14',
  C20: 'M3 4h18v13h-6l-3 4-3-4H3zM8 9h8m-8 4h4',
  C28: 'M12 3a9 9 0 1 1-9 9m1-4h.1m3-3h.1M12 8v4l3 2',
  C34: 'M3 4h7v16H3zM14 4h7v16h-7z',
}
const symbols: Record<string,string> = {
  C14:'folder', C15:'search', C16:'music', C17:'layers', C19:'list', C21:'info', C22:'popup',
  C23:'navigation', C24:'edit', C25:'search', C26:'calendar', C27:'upload', C29:'undo', C30:'rotate',
  C31:'list', C32:'table', C33:'more', C35:'grip', C36:'bold', C37:'layers',
  C38:'grip', C39:'edit', C40:'star', C41:'drop', C42:'rotate', C43:'check', C44:'sliders',
  C45:'arrow-right', C46:'calendar', C47:'user', C48:'list', C49:'eye-off', C50:'layers',
  C51:'menu', C52:'search', C53:'share', C54:'popup', C55:'check', C56:'image', C57:'plus',
  C58:'grid', C59:'image', C60:'chevron-down', C61:'sliders', C62:'menu', C63:'star', C64:'list',
  C65:'folder', C66:'popup', C67:'rotate', C68:'navigation', C69:'pause', C70:'copy', C71:'image', C72:'info', C73:'drop', C74:'calendar', C77:'info', C78:'table',
}
export function directoryIcon(id: string) {
  if (!paths[id]) return icon(symbols[id]!, 20)
  return `<svg aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7"
    stroke-linejoin="round" stroke-linecap="round" width="20" height="20" viewBox="0 0 24 24">
    <path d="${paths[id]}"/></svg>`
}
