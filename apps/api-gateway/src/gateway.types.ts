import type {
  NotificationResponseMessage,
  OrderResponseMessage,
  UserResponseMessage,
} from '@ynov/contracts'
import type { CircuitBreaker, RedisClient, RetryOptions } from '@ynov/platform'

export type GatewayClientSet = {
  user: Record<string, unknown>
  order: Record<string, unknown>
  notification: Record<string, unknown>
}

export type GatewayContext = {
  config: {
    port: number
  }
  redisClient: RedisClient
  clients: GatewayClientSet
  breaker: {
    user: CircuitBreaker
    order: CircuitBreaker
    notification: CircuitBreaker
  }
  helpers: {
    captureException: (error: unknown) => void
    invokeUnary: <TResponse>(
      client: Record<string, unknown>,
      methodName: string,
      request: object,
    ) => Promise<TResponse>
    retryWithBackoff: <T>(task: () => Promise<T>, options?: Partial<RetryOptions>) => Promise<T>
  }
}

export type ServiceRecordResponseMap = {
  user: UserResponseMessage
  order: OrderResponseMessage
  notification: NotificationResponseMessage
}

export type HealthResponse = {
  service: string
  status: string
}
