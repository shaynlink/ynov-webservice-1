import { Server } from '@grpc/grpc-js'
import { Effect } from 'effect'

import { type NotificationRecordMessage, grpcServiceNames } from '@ynov/contracts'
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

const serviceName = 'notification-service'

const toNotificationRecordMessage = (
  record: Record<string, unknown>,
): NotificationRecordMessage => ({
  id: resolveText(record.id),
  service: resolveText(record.service, serviceName),
  type: resolveText(record.type, 'notification'),
  channel: resolveText(record.channel, 'email'),
  message: resolveText(record.message),
})

const fromNotificationRecordMessage = (
  record: Partial<NotificationRecordMessage> | undefined,
): Record<string, unknown> => ({
  ...(record?.id ? { id: record.id } : {}),
  ...(typeof record?.channel === 'string' ? { channel: record.channel } : {}),
  ...(typeof record?.message === 'string' ? { message: record.message } : {}),
})

const program = Effect.gen(function* () {
  const config = loadServiceConfig(serviceName, {
    grpcPort: 50053,
    mongoDatabase: 'notifications',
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
  const serviceDefinition = getGrpcService(grpcServiceNames.notification)

  server.addService(
    serviceDefinition.service,
    createCrudGrpcHandlers<NotificationRecordMessage>({
      serviceName,
      collectionName: 'notifications',
      mongo,
      databaseName: config.mongoDatabase,
      redisClient,
      recordType: 'notification',
      getMethodName: 'GetNotification',
      saveMethodName: 'SaveNotification',
      buildDefaultRecord: (id) => ({
        id,
        service: serviceName,
        type: 'notification',
        channel: 'email',
        message: `Notification ${id}`,
      }),
      fromMessage: fromNotificationRecordMessage,
      toMessage: toNotificationRecordMessage,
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
