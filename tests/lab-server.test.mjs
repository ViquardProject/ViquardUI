import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { pathToFileURL } from 'node:url'
import { labServer } from '../tools/serve.mjs'

test('local preview advertises only available recordings and does not change the offline builds', async t => {
  const root = await mkdtemp(join(tmpdir(), 'viquard-preview-'))
  const server = labServer(pathToFileURL(join(root, 'tools', 'serve.mjs')))
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(root, { recursive: true, force: true })
  })
  const original = '<!doctype html><html lang="zh-CN"><body>画廊</body></html>'
  for (const dir of ['dist', 'artifacts']) await mkdir(join(root, dir))
  for (const page of ['index.html', 'dist/dock.html']) await writeFile(join(root, page), original)
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  const read = async path => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path)
    assert.equal(response.status, 200)
    return response.text()
  }
  assert.equal(await read('/'), original)
  const pack = join(root, 'artifacts', 'compare.html')
  await writeFile(pack, '')
  assert.equal(await read('/index.html'), original)
  await writeFile(pack, 'frames')
  assert.match(await read('/?theme=dark'), /<html data-comparison /)
  assert.equal(await read('/compare.html'), 'frames')
  assert.equal(await read('/dock.html'), original)
  await writeFile(join(root, 'artifacts', 'controls-replay.html'), 'dock')
  assert.match(await read('/dock.html'), /<html data-comparison /)
  await rm(pack)
  assert.equal(await read('/index.html?rail=0'), original)
})
