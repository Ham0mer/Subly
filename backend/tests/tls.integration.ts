import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, unlinkSync, rmdirSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { tmpdir } from 'node:os'
import { once } from 'node:events'
import { createServer, connect } from 'node:tls'
import { X509Certificate } from 'node:crypto'
import { test } from 'node:test'
import { readCertificate } from '../src/modules/asset/detect.ts'

test('真实 TLS 握手，验证 SNI、有效期和不受信的证书', async (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'subly-tls-'))
  const key = join(dir, 'key.pem')
  const crt = join(dir, 'cert.pem')
  t.after(() => {
    for (const f of [key, crt]) if (existsSync(f)) unlinkSync(f)
    rmdirSync(dir)
  })
  execFileSync(
    'openssl',
    [
      'req',
      '-new',
      '-x509',
      '-nodes',
      '-newkey',
      'rsa:2048',
      '-days',
      '2',
      '-subj',
      '/CN=test.example/O=Subly Test',
      '-addext',
      'subjectAltName=DNS:test.example',
      '-keyout',
      key,
      '-out',
      crt,
    ],
    { stdio: 'pipe' },
  )
  const cert = readFileSync(crt)
  const server = createServer({ cert, key: readFileSync(key) })
  server.listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(() => {
    server.close()
  })
  const address = server.address()
  assert.ok(address && typeof address !== 'string')
  const options = {
    host: '127.0.0.1',
    port: address.port,
    servername: 'test.example',
    rejectUnauthorized: true,
  }
  const info = await readCertificate(connect({ ...options, ca: cert }))
  assert.equal(info.issuer, 'Subly Test')
  assert.equal(info.expiry.toISOString(), new Date(new X509Certificate(cert).validTo).toISOString())
  await assert.rejects(readCertificate(connect(options)), /self.signed/i)
  await assert.rejects(
    readCertificate(connect({ ...options, ca: cert, servername: 'other.example' })),
    /altname|hostname/i,
  )
})
