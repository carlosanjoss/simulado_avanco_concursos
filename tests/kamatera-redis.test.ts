import { createHash } from 'node:crypto'
import type { Redis } from '@upstash/redis'
import { afterEach, expect, it, vi } from 'vitest'
import { compatibleRedis } from '@/lib/kamatera-redis.mjs'

afterEach(() => vi.unstubAllEnvs())

it('leaves the hosted client intact and translates only the Upstash script flag on Kamatera', async () => {
  const redis = { eval: vi.fn(), evalsha: vi.fn() } as unknown as Redis
  vi.stubEnv('KAMATERA_REDIS_COMPAT', '')
  expect(compatibleRedis(redis)).toBe(redis)
  vi.stubEnv('KAMATERA_REDIS_COMPAT', '1')
  const client = compatibleRedis(redis)
  const script = 'return 42'
  const flagged = '#!lua flags=allow-key-locking\n' + script
  const digest = (s: string) => createHash('sha1').update(s).digest('hex')
  await client.eval(flagged, [], [])
  expect(redis.eval).toHaveBeenCalledWith(script, [], [])
  await client.evalsha(digest(flagged), [], [])
  expect(redis.evalsha).toHaveBeenCalledWith(digest(script), [], [])
  await client.eval('#!lua flags=no-writes\nreturn 1', [], [])
  expect(redis.eval).toHaveBeenLastCalledWith('#!lua flags=no-writes\nreturn 1', [], [])
})
