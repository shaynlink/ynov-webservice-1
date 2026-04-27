import { Inject, Injectable, InternalServerErrorException } from '@nestjs/common'
import { Effect } from 'effect'

import { runEffect } from '@ynov/platform'

import { GATEWAY_CONTEXT } from './gateway.tokens.js'
import type { GatewayContext, HealthResponse, ServiceRecordResponseMap } from './gateway.types.js'

@Injectable()
export class GatewayService {
  public constructor(
    @Inject(GATEWAY_CONTEXT)
    private readonly context: GatewayContext,
  ) {}

  private runWithGatewayError<T>(effect: Effect.Effect<T, unknown>): Promise<T> {
    return runEffect(effect, {
      reportError: (error) => {
        this.context.helpers.captureException(error)
      },
      mapError: () => new InternalServerErrorException('Gateway error'),
    })
  }

  private async readRecord(
    service: keyof GatewayContext['clients'],
    methodName: string,
    id: string,
  ) {
    return this.runWithGatewayError(
      Effect.gen(this, function* () {
        const cacheKey = `gateway:${service}:${id}`
        const cachedValue = yield* Effect.tryPromise({
          try: () => this.context.redisClient.get(cacheKey),
          catch: (error) => error,
        })

        if (cachedValue) {
          return JSON.parse(cachedValue) as Record<string, unknown>
        }

        const response = yield* Effect.tryPromise({
          try: () =>
            this.context.breaker[service].execute(() =>
              this.context.helpers.retryWithBackoff(() =>
                this.context.helpers.invokeUnary<ServiceRecordResponseMap[typeof service]>(
                  this.context.clients[service],
                  methodName,
                  { id },
                ),
              ),
            ),
          catch: (error) => error,
        })

        const record = response.record as Record<string, unknown>

        yield* Effect.tryPromise({
          try: () => this.context.redisClient.set(cacheKey, JSON.stringify(record), { EX: 120 }),
          catch: (error) => error,
        })

        return record
      }),
    )
  }

  private async readHealth(service: keyof GatewayContext['clients']) {
    return this.runWithGatewayError(
      Effect.tryPromise({
        try: () =>
          this.context.breaker[service].execute(() =>
            this.context.helpers.retryWithBackoff(() =>
              this.context.helpers.invokeUnary<HealthResponse>(
                this.context.clients[service],
                'Health',
                {},
              ),
            ),
          ),
        catch: (error) => error,
      }),
    )
  }

  public async health() {
    const [user, order, notification] = await Promise.all([
      this.readHealth('user'),
      this.readHealth('order'),
      this.readHealth('notification'),
    ])

    return {
      gateway: 'ok',
      services: { user, order, notification },
    }
  }

  public async user(id: string) {
    return this.readRecord('user', 'GetUser', id)
  }

  public async order(id: string) {
    return this.readRecord('order', 'GetOrder', id)
  }

  public async notification(id: string) {
    return this.readRecord('notification', 'GetNotification', id)
  }

  public async aggregate(id: string) {
    return this.runWithGatewayError(
      Effect.tryPromise({
        try: async () => {
          const [user, order, notification] = await Promise.all([
            this.readRecord('user', 'GetUser', id),
            this.readRecord('order', 'GetOrder', id),
            this.readRecord('notification', 'GetNotification', id),
          ])

          return { user, order, notification }
        },
        catch: (error) => error,
      }),
    )
  }
}
