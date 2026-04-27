import { Server } from '@grpc/grpc-js'
import { Effect } from 'effect'

import { type UserRecordMessage, grpcServiceNames } from '@ynov/contracts'
import {
  captureException,
  connectMongo,
  connectRedis,
  createCrudGrpcHandlers,
  getGrpcService,
  initSentry,
  loadServiceConfig,
  resolveText,
  runEffect,
  startGrpcServer,
} from '@ynov/platform'

const serviceName = 'user-service'

const toUserRecordMessage = (record: Record<string, unknown>): UserRecordMessage => ({
  id: resolveText(record.id),
  service: resolveText(record.service, serviceName),
  type: resolveText(record.type, 'user'),
  name: resolveText(record.name),
  email: resolveText(record.email),
})

const fromUserRecordMessage = (
  record: Partial<UserRecordMessage> | undefined,
): Record<string, unknown> => ({
  ...(record?.id ? { id: record.id } : {}),
  ...(typeof record?.name === 'string' ? { name: record.name } : {}),
  ...(typeof record?.email === 'string' ? { email: record.email } : {}),
})

const program = Effect.gen(function* () {
  const config = loadServiceConfig(serviceName, {
    grpcPort: 50051,
    mongoDatabase: 'users',
  })

  initSentry({
    dsn: config.sentryDsn,
    environment: config.environment,
    serviceName,
  })

  const mongo = yield* Effect.tryPromise(() =>
    connectMongo(config.mongoUrl, [config.mongoDatabase]),
  )
  const redisClient = yield* Effect.tryPromise(() => connectRedis(config.redisUrl))

  const server = new Server()
  const serviceDefinition = getGrpcService(grpcServiceNames.user)

  server.addService(
    serviceDefinition.service,
    createCrudGrpcHandlers<UserRecordMessage>({
      serviceName,
      collectionName: 'users',
      mongo,
      databaseName: config.mongoDatabase,
      redisClient,
      recordType: 'user',
      getMethodName: 'GetUser',
      saveMethodName: 'SaveUser',
      buildDefaultRecord: (id) => ({
        id,
        service: serviceName,
        type: 'user',
        name: `User ${id}`,
        email: `${id}@example.local`,
      }),
      fromMessage: fromUserRecordMessage,
      toMessage: toUserRecordMessage,
      captureException,
    }),
  )

  yield* Effect.tryPromise(() => startGrpcServer(server, config.grpcPort))

  console.log(`${serviceName} listening on ${config.grpcPort}`)
})

try {
  await runEffect(program, {
    reportError: captureException,
    mapError: (error) => error,
  })
} catch (error) {
  captureException(error)
  console.error(error)
  process.exitCode = 1
}
