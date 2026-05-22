import { z } from 'zod'
import { createInvoice, fetchCatalog, getInvoice, getOrder, payInvoiceWithBalance } from './bitrefill.js'
import { requireWebhookSecret } from './env.js'
import { errorResponse, jsonResponse } from './http.js'
import { fetchPufferOverview } from './puffer.js'
import type { CatalogQuery, CreateInvoiceRequest, SwapQuoteRequest } from './types.js'
import { fetchUniswapQuote } from './uniswap.js'

const catalogQuerySchema = z.object({
  countryCode: z.string().optional(),
  languageCode: z.string().optional(),
  category: z.string().optional(),
  query: z.string().optional(),
  page: z.coerce.number().int().positive().optional(),
  pageSize: z.coerce.number().int().positive().max(100).optional(),
})

const invoiceRequestSchema = z.object({
  cart: z
    .array(
      z.object({
        productId: z.string().min(1),
        quantity: z.number().int().positive(),
        unitPrice: z.number().nonnegative(),
        unitCurrency: z.string().min(1),
      }),
    )
    .min(1),
  paymentMethod: z.enum(['ethereum', 'usdc_erc20', 'usdt_erc20']),
  email: z.string().email().optional(),
  mode: z.enum(['test', 'mainnet']),
})

const swapQuoteSchema = z.object({
  fromToken: z.string().min(1),
  toToken: z.string().min(1),
  amount: z.string().min(1),
  walletAddress: z.string().optional(),
})

function addCors(response: Response) {
  response.headers.set('access-control-allow-origin', '*')
  response.headers.set('access-control-allow-headers', 'content-type, x-signature')
  response.headers.set('access-control-allow-methods', 'GET,POST,OPTIONS')
  return response
}

function secureCompare(a: string, b: string): boolean {
  if (a.length !== b.length) {
    return false
  }
  let mismatch = 0
  for (let index = 0; index < a.length; index += 1) {
    mismatch |= a.charCodeAt(index) ^ b.charCodeAt(index)
  }
  return mismatch === 0
}

async function hmacSha256(secret: string, payload: string): Promise<string> {
  const encoder = new TextEncoder()
  const key = await crypto.subtle.importKey(
    'raw',
    encoder.encode(secret),
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  )
  const signature = await crypto.subtle.sign('HMAC', key, encoder.encode(payload))
  return Array.from(new Uint8Array(signature), (value) => value.toString(16).padStart(2, '0')).join('')
}

async function verifyWebhookSignature(payload: string, signature: string | null): Promise<boolean> {
  if (!signature) {
    return false
  }
  const secret = requireWebhookSecret()
  const digest = await hmacSha256(secret, payload)
  return secureCompare(digest, signature)
}

function ok(data: unknown) {
  return addCors(jsonResponse({ ok: true, data }))
}

function fail(message: string, status = 500, detail?: unknown) {
  return addCors(errorResponse(message, status, detail))
}

async function handleCatalog(request: Request) {
  const url = new URL(request.url)
  const parsed = catalogQuerySchema.safeParse(Object.fromEntries(url.searchParams))
  if (!parsed.success) {
    return fail('商品查询参数不合法', 400, parsed.error.flatten())
  }
  const data = await fetchCatalog(parsed.data as CatalogQuery)
  return ok(data)
}

async function handleCreateInvoice(request: Request) {
  const body = await request.json()
  const parsed = invoiceRequestSchema.safeParse(body)
  if (!parsed.success) {
    return fail('发票参数不合法', 400, parsed.error.flatten())
  }
  const data = await createInvoice(parsed.data as CreateInvoiceRequest)
  return ok(data)
}

async function handleInvoiceById(request: Request, invoiceId: string) {
  if (request.method === 'GET') {
    const data = await getInvoice(invoiceId)
    return ok(data)
  }
  if (request.method === 'POST') {
    const data = await payInvoiceWithBalance(invoiceId)
    return ok(data)
  }
  return fail('不支持的请求方法', 405)
}

async function handleOrderById(orderId: string) {
  const data = await getOrder(orderId)
  return ok(data)
}

async function handleWebhook(request: Request) {
  const raw = await request.text()
  const signature = request.headers.get('x-signature')
  if (!(await verifyWebhookSignature(raw, signature))) {
    return fail('Webhook 签名校验失败', 401)
  }
  const body = raw ? JSON.parse(raw) : {}
  return ok({
    accepted: true,
    event: body,
  })
}

async function handleSwapQuote(request: Request) {
  const payload = await request.json()
  const parsed = swapQuoteSchema.safeParse(payload)
  if (!parsed.success) {
    return fail('兑换报价参数不合法', 400, parsed.error.flatten())
  }
  const data = await fetchUniswapQuote(parsed.data as SwapQuoteRequest)
  return ok(data)
}

export async function handleRequest(request: Request): Promise<Response> {
  if (request.method === 'OPTIONS') {
    return addCors(new Response(null, { status: 204 }))
  }

  const url = new URL(request.url)
  const path = url.pathname

  try {
    if (path === '/api/catalog' && request.method === 'GET') {
      return await handleCatalog(request)
    }
    if (path === '/api/checkout/invoice') {
      if (request.method !== 'POST') {
        return fail('请使用 POST /api/checkout/invoice 创建发票', 405)
      }
      return await handleCreateInvoice(request)
    }
    if (path.startsWith('/api/checkout/invoice/')) {
      const invoiceId = path.replace('/api/checkout/invoice/', '')
      return await handleInvoiceById(request, invoiceId)
    }
    if (path.startsWith('/api/orders/') && request.method === 'GET') {
      const orderId = path.replace('/api/orders/', '')
      return await handleOrderById(orderId)
    }
    if (path === '/api/checkout/webhook' && request.method === 'POST') {
      return await handleWebhook(request)
    }
    if (path === '/api/puffer/overview' && request.method === 'GET') {
      return ok(await fetchPufferOverview())
    }
    if (path === '/api/swap/quote' && request.method === 'POST') {
      return await handleSwapQuote(request)
    }
    return fail('未找到接口', 404)
  } catch (error) {
    return fail(
      error instanceof Error ? error.message : '服务端未知错误',
      500,
      error instanceof Error ? undefined : error,
    )
  }
}
