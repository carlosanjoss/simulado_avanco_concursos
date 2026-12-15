import { Redis } from '@upstash/redis'
import { createClient } from '@supabase/supabase-js'

const app = 'http://127.0.0.1:3000'
const client = createClient(process.env.SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY)
const request = async (path, headers = {}) => {
  const result = await fetch(app + path, { headers, redirect: 'error', signal: AbortSignal.timeout(300000) })
  if (!result.ok) throw new Error(path + ' HTTP ' + result.status)
  return result.json()
}
if (process.argv[2] === 'cleanup') {
  const result = await request('/api/cron/cleanup', { Authorization: 'Bearer ' + process.env.CRON_SECRET })
  if (!result.success) throw new Error('cleanup failed')
  console.log(result)
} else {
  const [health, redis, vector, buckets] = await Promise.all([
    request('/api/health'), Redis.fromEnv().ping(),
    client.from('simulado_documents').select('id').limit(1),
    client.storage.listBuckets()
  ])
  if (health.status !== 'healthy' || redis !== 'PONG' || vector.error || buckets.error) {
    throw new Error('Dependency unavailable')
  }
}
