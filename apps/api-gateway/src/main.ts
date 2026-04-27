import 'reflect-metadata'

import { NestFactory } from '@nestjs/core'

import { grpcServiceNames } from '@ynov/contracts'
import {
  CircuitBreaker,
  captureException,
  connectRedis,
  createGrpcClient,
  initSentry,
  invokeUnary,
  loadGatewayConfig,
  retryWithBackoff,
} from '@ynov/platform'

import { createAppModule } from './app.module.js'

import type { GatewayClientSet } from './gateway.types.js'

const createGatewayClientSet = (
  config: ReturnType<typeof loadGatewayConfig>,
): GatewayClientSet => ({
  user: createGrpcClient<Record<string, unknown>>(grpcServiceNames.user, config.userServiceUrl),
  order: createGrpcClient<Record<string, unknown>>(grpcServiceNames.order, config.orderServiceUrl),
  notification: createGrpcClient<Record<string, unknown>>(
    grpcServiceNames.notification,
    config.notificationServiceUrl,
  ),
})

const bootstrap = async () => {
  const config = loadGatewayConfig()

  initSentry({
    dsn: config.sentryDsn,
    environment: config.environment,
    serviceName: 'api-gateway',
  })

  const redisClient = await connectRedis(config.redisUrl)
  const clients = createGatewayClientSet(config)
  const breaker = {
    user: new CircuitBreaker(),
    order: new CircuitBreaker(),
    notification: new CircuitBreaker(),
  }

  const app = await NestFactory.create(
    createAppModule({
      config,
      redisClient,
      clients,
      breaker,
      helpers: {
        captureException,
        invokeUnary,
        retryWithBackoff,
      },
    }),
  )

  await app.listen(config.port, '0.0.0.0')

  console.log(`api-gateway listening on ${config.port}`)
}

bootstrap().catch((error) => {
  captureException(error)
  console.error(error)
  process.exitCode = 1
})
