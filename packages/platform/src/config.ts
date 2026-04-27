export interface ServiceConfig {
  serviceName: string
  grpcPort: number
  mongoUrl: string
  mongoDatabase: string
  redisUrl: string
  sentryDsn?: string
  environment: string
}

export interface GatewayConfig {
  port: number
  userServiceUrl: string
  orderServiceUrl: string
  notificationServiceUrl: string
  redisUrl: string
  sentryDsn?: string
  environment: string
}

const readEnv = (name: string, fallback?: string) => {
  const value = process.env[name] ?? fallback

  if (value === undefined || value === '') {
    throw new Error(`Missing required environment variable: ${name}`)
  }

  return value
}

const readNumber = (name: string, fallback: number) => {
  const rawValue = process.env[name]

  if (rawValue === undefined || rawValue === '') {
    return fallback
  }

  const value = Number(rawValue)

  if (Number.isNaN(value)) {
    throw new Error(`Environment variable ${name} must be a number`)
  }

  return value
}

export const loadServiceConfig = (
  serviceName: string,
  defaults: { grpcPort: number; mongoDatabase: string },
): ServiceConfig => ({
  serviceName,
  grpcPort: readNumber(`${serviceName.toUpperCase()}_PORT`, defaults.grpcPort),
  mongoUrl: readEnv('MONGO_URL', 'mongodb://localhost:27017'),
  mongoDatabase: readEnv(`${serviceName.toUpperCase()}_DB`, defaults.mongoDatabase),
  redisUrl: readEnv('REDIS_URL', 'redis://localhost:6379'),
  sentryDsn: process.env.SENTRY_DSN,
  environment: readEnv('NODE_ENV', 'development'),
})

export const loadGatewayConfig = (): GatewayConfig => ({
  port: readNumber('GATEWAY_PORT', 8080),
  userServiceUrl: readEnv('USER_SERVICE_URL', '127.0.0.1:50051'),
  orderServiceUrl: readEnv('ORDER_SERVICE_URL', '127.0.0.1:50052'),
  notificationServiceUrl: readEnv('NOTIFICATION_SERVICE_URL', '127.0.0.1:50053'),
  redisUrl: readEnv('REDIS_URL', 'redis://localhost:6379'),
  sentryDsn: process.env.SENTRY_DSN,
  environment: readEnv('NODE_ENV', 'development'),
})
