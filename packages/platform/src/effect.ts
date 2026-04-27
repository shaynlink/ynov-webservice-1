import { Effect } from 'effect'

type RunEffectOptions<E> = {
  mapError: (error: E) => Error
  reportError?: (error: E) => void
}

export const runEffect = <T, E>(effect: Effect.Effect<T, E>, options: RunEffectOptions<E>) =>
  Effect.runPromise(
    effect.pipe(
      Effect.tapError((error) =>
        Effect.sync(() => {
          options.reportError?.(error)
        }),
      ),
      Effect.mapError(options.mapError),
    ),
  )
