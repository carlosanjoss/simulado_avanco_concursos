import { NextRequest } from 'next/server'
import { afterEach, expect, it, vi } from 'vitest'
import { proxy } from '@/proxy'

afterEach(() => vi.unstubAllEnvs())

it('only forwards the authenticated Kamatera scheduler to the cleanup handler', async () => {
  const secret = crypto.randomUUID()
  vi.stubEnv('CRON_SECRET', secret)
  const call = (token = secret, path = '/api/cron/cleanup', method = 'GET') =>
    proxy(new NextRequest('https://example.invalid' + path, {
      method, headers: { authorization: 'Bearer ' + token },
    }))
  vi.stubEnv('KAMATERA_INTERNAL_CRON', '')
  expect((await call()).status).toBe(307)
  vi.stubEnv('KAMATERA_INTERNAL_CRON', '1')
  expect((await call()).status).toBe(200)
  expect((await call('wrong')).status).toBe(307)
  expect((await call(secret, '/dashboard')).status).toBe(307)
  expect((await call(secret, undefined, 'POST')).status).toBe(307)
})
