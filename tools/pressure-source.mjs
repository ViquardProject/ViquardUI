// Local browsers managed by an organisation can forbid file: URLs. Serve only
// the same three immutable fixtures on a short-lived, ephemeral loopback port.
import { createServer } from 'node:http'
import { once } from 'node:events'
import { readFileSync } from 'node:fs'
import { createHash } from 'node:crypto'

export async function pressureSource(loopback) {
  const paths = ['dist/native.html','dist/base.html','index.html']
  const files = new Map(paths.map(path => [path,readFileSync(new URL('../'+path,import.meta.url))]))
  let server, base = new URL('../',import.meta.url).href
  if (loopback) {
    server = createServer((req,res) => {
      const body = req.method === 'GET' && files.get(req.url.slice(1))
      if (!body) return res.writeHead(req.url==='/favicon.ico' ? 204 : 404).end()
      res.writeHead(200,{'Content-Type':'text/html; charset=utf-8','Cache-Control':'no-store'}).end(body)
    })
    server.listen(0,'127.0.0.1')
    await once(server,'listening')
    base = 'http://127.0.0.1:'+server.address().port+'/'
  }
  return {
    url: path => new URL(path,base).href,
    sha: path => createHash('sha256').update(files.get(path)).digest('hex'),
    accepts: request => !/^https?:/.test(request.url()) ||
      (loopback && request.isNavigationRequest() && paths.some(p => base+p === request.url())),
    close: () => server?.close()
  }
}
