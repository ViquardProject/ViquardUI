import { createServer } from 'node:http'
import { readFile, stat } from 'node:fs/promises'

const port = Number(process.env.PORT ?? 4173)
const host = '127.0.0.1'
// Keep the gallery independent of the optional, local comparison recordings.
const pages = new Map([
  ['/', '../index.html'],
  ['/index.html', '../index.html'],
  ['/dock.html', '../dist/dock.html'],
  ['/dark-replay.html', '../artifacts/dark-replay.html'],
  ['/volume-replay.html', '../artifacts/volume-replay.html'],
  ['/compare.html', '../artifacts/compare.html'],
  ['/fast-switch.html', '../artifacts/fast-switch.html'],
  ['/controls-replay.html', '../artifacts/controls-replay.html'],
  ['/fields-replay.html', '../artifacts/fields-replay.html'],
  ['/navigation-replay.html', '../artifacts/navigation-replay.html'],
  ['/switch-replay.html', '../artifacts/switch-replay.html'],
  ['/optical-timing.html', '../artifacts/optical-timing.html']
])
// Advertise optional recordings in the local response only. Static and
// offline builds stay self-contained, with no probe on each page load.
const recordings = new Map([
  ['../index.html', '/compare.html'],
  ['../dist/dock.html', '/controls-replay.html']
])

export function labServer(base = import.meta.url) {
  return createServer(async (req, res) => {
    const route = req.url?.split('?')[0]
    const frames = /^\/replays\/(?:C\d{2}|(?:controls|dark|switch|volume|page|close|mac|ios)-[a-z-]+)\.js$/.test(route)
    const path = frames ? '../artifacts' + route : pages.get(route)
    if (!path) return res.writeHead(404).end()
    try {
      let page = await readFile(new URL(path, base))
      const recording = recordings.get(path)
      if (recording) {
        const file = await stat(new URL(pages.get(recording), base)).catch(() => null)
        if (file?.isFile() && file.size > 0) page = page.toString().replace('<html ', '<html data-comparison ')
      }
      const mime = frames ? 'text/javascript' : 'text/html'
      res.writeHead(200, { 'content-type': mime + '; charset=utf-8', 'cache-control': 'no-store' }).end(page)
    } catch {
      if (path === '../index.html') res.writeHead(503).end('Run pnpm build first')
      else res.writeHead(404).end('Local comparison recording unavailable')
    }
  })
}

if (import.meta.main) labServer().listen(port, host, () => console.log(`Viquard UI · http://${host}:${port}/`))
