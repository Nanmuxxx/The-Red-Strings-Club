export class ApiError extends Error {
  constructor(readonly status: number, readonly code: string) {
    super(code)
  }
}

export async function readBounded(
  message: Request | Response, limit: number, tooLarge: ApiError, signal: AbortSignal,
): Promise<string> {
  signal.throwIfAborted()
  const reader = message.body?.getReader()
  if (!reader) return ''
  // Cancellation also releases a stalled read on a chunked request or upstream body.
  const cancel = () => { void reader.cancel().catch(() => {}) }
  signal.addEventListener('abort', cancel, { once: true })
  const decoder = new TextDecoder('utf-8', { fatal: true })
  let bytes = 0
  let text = ''
  try {
    if (Number(message.headers.get('content-length')) > limit) {
      cancel()
      throw tooLarge
    }
    for (;;) {
      const { done, value } = await reader.read()
      signal.throwIfAborted()
      if (done) return text + decoder.decode()
      bytes += value.byteLength
      if (bytes > limit) {
        cancel()
        throw tooLarge
      }
      text += decoder.decode(value, { stream: true })
    }
  } finally {
    reader.releaseLock()
    signal.removeEventListener('abort', cancel)
  }
}
