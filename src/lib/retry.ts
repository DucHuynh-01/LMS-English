export const MAX_RETRIES = 3

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

/** Chạy `run`; gặp lỗi đáng thử lại thì thử thêm tối đa 3 lần, mỗi lần chờ lâu hơn. */
export async function withRetry<T>(
  run: () => Promise<T>,
  shouldRetry: (error: unknown) => boolean,
  onRetry: (retry: number) => void,
): Promise<T> {
  for (let retry = 1; ; retry++) {
    try {
      return await run()
    } catch (error) {
      if (retry > MAX_RETRIES || !shouldRetry(error)) throw error
      onRetry(retry)
      await wait(retry * 1000)
    }
  }
}

export function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('timeout')), ms)
    promise.then(resolve, reject).finally(() => clearTimeout(timer))
  })
}
