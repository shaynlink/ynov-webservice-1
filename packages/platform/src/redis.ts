import { type RedisClientType, createClient } from 'redis'

export type RedisClient = ReturnType<typeof createClient>

export const connectRedis = async (redisUrl: string): Promise<RedisClient> => {
  const client = createClient({ url: redisUrl })

  client.on('error', (error) => {
    console.error('Redis client error', error)
  })

  await client.connect()

  return client
}
