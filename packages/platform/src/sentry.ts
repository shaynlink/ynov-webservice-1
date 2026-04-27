import * as Sentry from '@sentry/node'

export interface SentryConfig {
  dsn?: string
  environment: string
  serviceName: string
}

export const initSentry = ({ dsn, environment, serviceName }: SentryConfig) => {
  if (!dsn) {
    return null
  }

  Sentry.init({
    dsn,
    environment,
    release: serviceName,
    tracesSampleRate: 1,
  })

  return Sentry
}

export const captureException = (error: unknown) => {
  if (Sentry.getClient()) {
    Sentry.captureException(error)
  }
}
