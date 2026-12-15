// Only in disposable CI. Feed via stdin inside the app container.
import assert from 'node:assert/strict'
import { Redis } from '@upstash/redis'
import { Ratelimit } from '@upstash/ratelimit'
import { createClient } from '@supabase/supabase-js'
import { compatibleRedis } from './kamatera/kamatera-redis.mjs'

assert.equal(process.env.OPENROUTER_API_KEY, 'offline-test-only')
const limiter = new Ratelimit({ redis: compatibleRedis(Redis.fromEnv()), limiter: Ratelimit.slidingWindow(2, '1 m'),
  prefix: crypto.randomUUID(), analytics: true })
for (const expected of [true, true, false]) {
  const result = await limiter.limit('test')
  assert.equal(result.success, expected)
  await result.pending
}
const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const search = await client.rpc('match_simulado_chunks', {
  query_embedding: Array(384).fill(0.01), match_threshold: -1, match_count: 1,
  p_document_id: crypto.randomUUID(), p_user_id: crypto.randomUUID(), p_page_from: 1, p_page_to: 2,
})
assert.equal(search.error, null)
assert.deepEqual(search.data, [])
const bucket = crypto.randomUUID()
assert.equal((await client.storage.createBucket(bucket)).error, null)
const store = client.storage.from(bucket)
assert.equal((await store.upload('test.txt', Buffer.from('avanco'))).error, null)
assert.equal(await (await store.download('test.txt')).data.text(), 'avanco')
const redirect = await fetch('http://127.0.0.1:3000/api/cron/cleanup', { redirect: 'manual' })
assert.equal(redirect.status, 307)
// Exercise the actual Next.js bundle, including its Redis adapter and Prisma login.
const email = crypto.randomUUID() + '@example.invalid'
for (let i = 0; i <= 10; i++) {
  const res = await fetch('http://127.0.0.1:3000/api/auth/signin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password: crypto.randomUUID() }),
  })
  assert.equal(res.status, i < 10 ? 401 : 429)
}
console.log('Redis, Storage and cron authorization OK')
