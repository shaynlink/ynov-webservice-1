import { Effect } from 'effect'

import { runEffect } from './effect.js'
import { type MongoContext, withMongoTransaction } from './mongo.js'
import type { RedisClient } from './redis.js'

type RecordEntity = Record<string, unknown>

type GrpcCallback = (error: Error | null, value?: unknown) => void

type SaveRequest<TMessage> = {
  request?: {
    record?: Partial<TMessage>
  }
}

type GetRequest = {
  request?: {
    id?: string
  }
}

type CreateCrudGrpcHandlersOptions<TMessage> = {
  serviceName: string
  collectionName: string
  mongo: MongoContext
  databaseName: string
  redisClient: RedisClient
  recordType: string
  getMethodName: string
  saveMethodName: string
  buildDefaultRecord: (id: string) => RecordEntity
  fromMessage: (record: Partial<TMessage> | undefined) => RecordEntity
  toMessage: (record: RecordEntity) => TMessage
  captureException: (error: unknown) => void
}

const encodeEntity = (entity: RecordEntity) => JSON.stringify(entity)

export const resolveRecordId = (value: unknown) =>
  typeof value === 'string' && value.length > 0 ? value : crypto.randomUUID()

export const resolveText = (value: unknown, fallback = '') =>
  typeof value === 'string' ? value : fallback

export const resolveNumber = (value: unknown, fallback = 0) =>
  typeof value === 'number' && Number.isFinite(value) ? value : fallback

export const toError = (error: unknown, message: string) =>
  error instanceof Error ? error : new Error(`${message}: ${String(error)}`)

export const createCrudGrpcHandlers = <TMessage>(
  options: CreateCrudGrpcHandlersOptions<TMessage>,
): Record<string, (call: unknown, callback: GrpcCallback) => void> => {
  const database = options.mongo.databases[options.databaseName]
  const collection = database.collection<RecordEntity>(options.collectionName)

  const loadRecord = (id: string) =>
    Effect.tryPromise({
      try: async () => {
        const cacheKey = `${options.serviceName}:${id}`
        const cachedValue = await options.redisClient.get(cacheKey)

        if (cachedValue) {
          return JSON.parse(cachedValue) as RecordEntity
        }

        const record = (await collection.findOne({ id })) ?? options.buildDefaultRecord(id)

        await collection.updateOne({ id }, { $set: record }, { upsert: true })
        await options.redisClient.set(cacheKey, encodeEntity(record), { EX: 300 })

        return record
      },
      catch: (error) => toError(error, `${options.serviceName} load failed`),
    })

  const saveRecord = (payload: RecordEntity) =>
    Effect.gen(function* () {
      const record: RecordEntity = {
        ...payload,
        id: resolveRecordId(payload.id),
        service: options.serviceName,
        type: options.recordType,
      }

      const cacheKey = `${options.serviceName}:${record.id}`

      const previousRecord = (yield* Effect.tryPromise({
        try: () => collection.findOne({ id: record.id }),
        catch: (error) => toError(error, `${options.serviceName} previous state read failed`),
      })) as RecordEntity | null

      yield* Effect.tryPromise({
        try: () =>
          withMongoTransaction(options.mongo.client, async (session) => {
            await collection.updateOne(
              { id: record.id },
              { $set: record },
              { upsert: true, session },
            )
          }),
        catch: (error) => toError(error, `${options.serviceName} mongo transaction failed`),
      })

      const cacheWriteEffect = Effect.tryPromise({
        try: () => options.redisClient.set(cacheKey, encodeEntity(record), { EX: 300 }),
        catch: (error) => toError(error, `${options.serviceName} cache update failed`),
      })

      yield* cacheWriteEffect.pipe(
        Effect.catchAll((cacheError) =>
          Effect.gen(function* () {
            const compensationEffect = Effect.tryPromise({
              try: () =>
                withMongoTransaction(options.mongo.client, async (session) => {
                  if (previousRecord) {
                    await collection.updateOne(
                      { id: record.id },
                      { $set: previousRecord },
                      { upsert: true, session },
                    )

                    return
                  }

                  await collection.deleteOne({ id: record.id }, { session })
                }),
              catch: (error) => toError(error, `${options.serviceName} compensation failed`),
            })

            yield* compensationEffect.pipe(
              Effect.tapError((compensationError) =>
                Effect.sync(() => {
                  options.captureException(compensationError)
                }),
              ),
              Effect.catchAll(() => Effect.void),
            )

            return yield* Effect.fail(cacheError)
          }),
        ),
      )

      return record
    })

  const executeHandler = <T>(effect: Effect.Effect<T, Error>, callback: GrpcCallback) => {
    runEffect(effect, {
      reportError: options.captureException,
      mapError: (error) => error,
    })
      .then((value) => {
        callback(null, value)
      })
      .catch((error) => {
        callback(toError(error, `${options.serviceName} handler failed`))
      })
  }

  return {
    Health: (_call: unknown, callback: GrpcCallback) => {
      callback(null, { service: options.serviceName, status: 'ok' })
    },
    [options.getMethodName]: (call: unknown, callback: GrpcCallback) => {
      executeHandler(
        Effect.gen(function* () {
          const request = (call as GetRequest).request
          const id =
            typeof request?.id === 'string' && request.id.length > 0 ? request.id : 'anonymous'
          const record = yield* loadRecord(id)

          return {
            record: options.toMessage(record),
          }
        }),
        callback,
      )
    },
    [options.saveMethodName]: (call: unknown, callback: GrpcCallback) => {
      executeHandler(
        Effect.gen(function* () {
          const request = (call as SaveRequest<TMessage>).request
          const payload = options.fromMessage(request?.record)
          const record = yield* saveRecord(payload)

          return {
            record: options.toMessage(record),
          }
        }),
        callback,
      )
    },
  }
}
