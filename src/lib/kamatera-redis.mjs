import { createHash } from 'node:crypto'

// Redis executes the entire Lua script atomically. Only Upstash recognizes
// the key-locking directive. Cache the new SHA for subsequent EVALSHA calls.
const sha = script => createHash('sha1').update(script).digest('hex')

/** @param {import('@upstash/redis').Redis} redis */
export function compatibleRedis(redis) {
  if (process.env.KAMATERA_REDIS_COMPAT !== '1') return redis
  const hashes = new Map()
  return new Proxy(redis, {
    get(target, property) {
      if (property === 'eval') return (script, keys, args) => {
        const standard = script.replace(/^#!lua flags=allow-key-locking\r?\n/, '')
        if (standard !== script) hashes.set(sha(script), sha(standard))
        return target.eval(standard, keys, args)
      }
      if (property === 'evalsha') return (hash, keys, args) =>
        target.evalsha(hashes.get(hash) ?? hash, keys, args)
      return Reflect.get(target, property, target)
    },
  })
}
