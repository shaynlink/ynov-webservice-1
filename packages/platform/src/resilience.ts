export interface RetryOptions {
  retries: number
  initialDelayMs: number
  maxDelayMs: number
}

export interface CircuitBreakerOptions {
  failureThreshold: number
  cooldownMs: number
}

const defaultRetryOptions: RetryOptions = {
  retries: 4,
  initialDelayMs: 100,
  maxDelayMs: 2_000,
}

const defaultCircuitBreakerOptions: CircuitBreakerOptions = {
  failureThreshold: 5,
  cooldownMs: 10_000,
}

export const retryWithBackoff = async <T>(
  task: () => Promise<T>,
  options: Partial<RetryOptions> = {},
): Promise<T> => {
  const retryOptions = { ...defaultRetryOptions, ...options }
  let delay = retryOptions.initialDelayMs
  let lastError: unknown

  for (let attempt = 0; attempt <= retryOptions.retries; attempt += 1) {
    try {
      return await task()
    } catch (error) {
      lastError = error

      if (attempt === retryOptions.retries) {
        break
      }

      await new Promise((resolve) => setTimeout(resolve, delay))
      delay = Math.min(delay * 2, retryOptions.maxDelayMs)
    }
  }

  throw lastError instanceof Error ? lastError : new Error('Retry failed')
}

export class CircuitBreaker {
  private readonly options: CircuitBreakerOptions

  private failureCount = 0

  private openedUntil = 0

  public constructor(options: Partial<CircuitBreakerOptions> = {}) {
    this.options = { ...defaultCircuitBreakerOptions, ...options }
  }

  public async execute<T>(task: () => Promise<T>): Promise<T> {
    if (Date.now() < this.openedUntil) {
      throw new Error('Circuit breaker is open')
    }

    try {
      const result = await task()

      this.failureCount = 0
      this.openedUntil = 0

      return result
    } catch (error) {
      this.failureCount += 1

      if (this.failureCount >= this.options.failureThreshold) {
        this.openedUntil = Date.now() + this.options.cooldownMs
      }

      throw error
    }
  }
}
