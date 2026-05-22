import { z } from 'zod'
import { assertBitrefillReady, serverEnv } from './env.js'
import { fetchWithRetry } from './http.js'
import type { CatalogQuery, CreateInvoiceRequest } from './types.js'

const productListSchema = z.object({
  products: z.array(z.record(z.string(), z.unknown())).optional(),
  data: z.array(z.record(z.string(), z.unknown())).optional(),
})

async function bitrefillFetch(path: string, init: RequestInit = {}) {
  assertBitrefillReady()
  const response = await fetchWithRetry(`${serverEnv.bitrefillBaseUrl}${path}`, {
    ...init,
    headers: {
      'content-type': 'application/json',
      Authorization: `Bearer ${serverEnv.bitrefillApiKey}`,
      ...(init.headers ?? {}),
    },
  })
  const text = await response.text()
  let body: unknown = {}
  try {
    body = text ? JSON.parse(text) : {}
  } catch {
    body = { raw: text }
  }
  return {
    ok: response.ok,
    status: response.status,
    headers: response.headers,
    body,
  }
}

function buildProductPath(query: CatalogQuery): string {
  const params = new URLSearchParams()
  if (query.countryCode) params.set('countryCode', query.countryCode)
  if (query.languageCode) params.set('languageCode', query.languageCode)
  if (query.category) params.set('category', query.category)
  if (query.page) params.set('page', String(query.page))
  if (query.pageSize) params.set('pageSize', String(query.pageSize))
  if (query.query) params.set('query', query.query)
  const search = params.toString()
  return `/v2/products${search ? `?${search}` : ''}`
}

function mapCatalog(raw: unknown) {
  const parsed = productListSchema.safeParse(raw)
  const source = parsed.success ? (parsed.data.products ?? parsed.data.data ?? []) : []
  return source.map((item) => {
    const row = item as Record<string, unknown>
    return {
      id: String(row.id ?? row.productId ?? row.sku ?? ''),
      name: String(row.name ?? row.title ?? 'Unknown Product'),
      price: Number(row.price ?? row.faceValue ?? 0),
      currency: String(row.currency ?? row.localCurrency ?? 'USD'),
      imageUrl: String(row.imageUrl ?? row.logo ?? ''),
      category: String(row.category ?? row.type ?? 'gift-card'),
      region: String(row.countryCode ?? row.region ?? 'GLOBAL'),
      raw: row,
    }
  })
}

export async function fetchCatalog(query: CatalogQuery) {
  const result = await bitrefillFetch(buildProductPath(query), { method: 'GET' })
  if (!result.ok) {
    throw new Error(`Bitrefill catalog error: ${result.status}`)
  }
  return {
    items: mapCatalog(result.body),
    rateLimit: {
      limit: result.headers.get('x-ratelimit-limit'),
      remaining: result.headers.get('x-ratelimit-remaining'),
      reset: result.headers.get('x-ratelimit-reset'),
    },
    raw: result.body,
  }
}

function mapInvoicePayload(payload: CreateInvoiceRequest) {
  return {
    payment_method: payload.paymentMethod,
    lineItems: payload.cart.map((item) => ({
      productId: item.productId,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      unitCurrency: item.unitCurrency,
    })),
    email: payload.email,
    metadata: {
      mode: payload.mode,
      source: 'wallet-commerce-assistant',
    },
  }
}

export async function createInvoice(payload: CreateInvoiceRequest) {
  const result = await bitrefillFetch('/v2/invoices', {
    method: 'POST',
    body: JSON.stringify(mapInvoicePayload(payload)),
  })
  if (!result.ok) {
    throw new Error(`Bitrefill create invoice error: ${result.status}`)
  }
  return result.body
}

export async function getInvoice(invoiceId: string) {
  const result = await bitrefillFetch(`/v2/invoices/${invoiceId}`, { method: 'GET' })
  if (!result.ok) {
    throw new Error(`Bitrefill invoice fetch error: ${result.status}`)
  }
  return result.body
}

export async function payInvoiceWithBalance(invoiceId: string) {
  const result = await bitrefillFetch(`/v2/invoices/${invoiceId}/pay`, { method: 'POST' })
  if (!result.ok) {
    throw new Error(`Bitrefill invoice pay error: ${result.status}`)
  }
  return result.body
}

export async function getOrder(orderId: string) {
  const result = await bitrefillFetch(`/v2/orders/${orderId}`, { method: 'GET' })
  if (!result.ok) {
    throw new Error(`Bitrefill order fetch error: ${result.status}`)
  }
  return result.body
}
