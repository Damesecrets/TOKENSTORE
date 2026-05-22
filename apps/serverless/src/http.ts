const DEFAULT_RETRYABLE = new Set([408, 409, 425, 429, 500, 502, 503, 504])

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms))
}

function parseRetryAfter(value: string | null): number | undefined {
  if (!value) {
    return undefined
  }
  const seconds = Number(value)
  if (Number.isFinite(seconds)) {
    return Math.max(0, seconds * 1000)
  }
  const date = Date.parse(value)
  if (Number.isFinite(date)) {
    return Math.max(0, date - Date.now())
  }
  return undefined
}

export async function fetchWithRetry(
  input: RequestInfo | URL,
  init: RequestInit,
  maxRetries = 3,
): Promise<Response> {
  let attempt = 0
  while (true) {
    const response = await fetch(input, init)
    if (!DEFAULT_RETRYABLE.has(response.status) || attempt >= maxRetries) {
      return response
    }
    const retryAfter = parseRetryAfter(response.headers.get('retry-after'))
    const waitMs = retryAfter ?? Math.min(5000, 400 * 2 ** attempt)
    await sleep(waitMs)
    attempt += 1
  }
}

export function jsonResponse(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
    },
  })
}

export function errorResponse(message: string, status = 500, detail?: unknown): Response {
  return jsonResponse(
    {
      ok: false,
      message,
      detail,
    },
    status,
  )
}
