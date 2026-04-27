import { Server } from '@grpc/grpc-js'
import { Effect } from 'effect'

import { type OrderRecordMessage, grpcServiceNames } from '@ynov/contracts'
import {
  captureException,
  connectMongo,
  connectRedis,
  createCrudGrpcHandlers,
  getGrpcService,
  initSentry,
  loadServiceConfig,
  resolveNumber,
  resolveText,
  runEffect,
  startGrpcServer,
} from '@ynov/platform'

const serviceName = 'order-service'

const toOrderRecordMessage = (record: Record<string, unknown>): OrderRecordMessage => ({
  id: resolveText(record.id),
  service: resolveText(record.service, serviceName),
  type: resolveText(record.type, 'order'),
  status: resolveText(record.status, 'pending'),
  total: resolveNumber(record.total),
})

const fromOrderRecordMessage = (
  record: Partial<OrderRecordMessage> | undefined,
): Record<string, unknown> => ({
  ...(record?.id ? { id: record.id } : {}),
  ...(typeof record?.status === 'string' ? { status: record.status } : {}),
  ...(typeof record?.total === 'number' ? { total: record.total } : {}),
})

const program = Effect.gen(function* () {
  const config = loadServiceConfig(serviceName, {
    grpcPort: 50052,
    mongoDatabase: 'orders',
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
  const serviceDefinition = getGrpcService(grpcServiceNames.order)

  server.addService(
    serviceDefinition.service,
    createCrudGrpcHandlers<OrderRecordMessage>({
      serviceName,
      collectionName: 'orders',
      mongo,
      databaseName: config.mongoDatabase,
      redisClient,
      recordType: 'order',
      getMethodName: 'GetOrder',
      saveMethodName: 'SaveOrder',
      buildDefaultRecord: (id) => ({
        id,
        service: serviceName,
        type: 'order',
        status: 'pending',
        total: 0,
      }),
      fromMessage: fromOrderRecordMessage,
      toMessage: toOrderRecordMessage,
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
