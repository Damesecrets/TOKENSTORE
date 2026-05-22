import { SERVERLESS_BASE_URL } from './constants'

interface ApiSuccess<T> {
  ok: true
  data: T
}

interface ApiFailure {
  ok: false
  message: string
  detail?: unknown
}

type ApiEnvelope<T> = ApiSuccess<T> | ApiFailure

async function readJson<T>(response: Response): Promise<ApiEnvelope<T>> {
  const text = await response.text()
  if (!text) {
    return { ok: false, message: '服务端返回空响应' }
  }
  try {
    return JSON.parse(text) as ApiEnvelope<T>
  } catch {
    return { ok: false, message: '服务端返回了非法 JSON' }
  }
}

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(`${SERVERLESS_BASE_URL}${path}`, {
    method: 'GET',
  })
  const envelope = await readJson<T>(response)
  if (!response.ok || !envelope.ok) {
    throw new Error(envelope.ok ? `请求失败: ${response.status}` : envelope.message)
  }
  return envelope.data
}

export async function apiPost<T, B>(path: string, body: B): Promise<T> {
  const response = await fetch(`${SERVERLESS_BASE_URL}${path}`, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
    },
    body: JSON.stringify(body),
  })
  const envelope = await readJson<T>(response)
  if (!response.ok || !envelope.ok) {
    throw new Error(envelope.ok ? `请求失败: ${response.status}` : envelope.message)
  }
  return envelope.data
}
