import { apiGet, apiPost } from '../../lib/http-client'
import type {
  CatalogItem,
  CheckoutSession,
  InvoiceViewModel,
  OrderViewModel,
  StakePosition,
  SwapQuote,
} from '../../types/domain'

interface CatalogResponse {
  items: CatalogItem[]
}

interface InvoiceResponse {
  id?: string
  invoiceId?: string
  status?: string
  payment?: {
    address?: string
    currency?: string
    price?: string
  }
  orderId?: string
}

function normalizeInvoice(raw: InvoiceResponse): InvoiceViewModel {
  return {
    invoiceId: String(raw.id ?? raw.invoiceId ?? ''),
    status: String(raw.status ?? 'unknown'),
    paymentAddress: raw.payment?.address,
    paymentCurrency: raw.payment?.currency,
    paymentPrice: raw.payment?.price,
    orderId: raw.orderId,
    raw,
  }
}

export async function fetchCatalog(params: {
  countryCode: string
  languageCode: string
  query: string
}) {
  const search = new URLSearchParams({
    countryCode: params.countryCode,
    languageCode: params.languageCode,
    query: params.query,
  })
  const data = await apiGet<CatalogResponse>(`/api/catalog?${search.toString()}`)
  return data.items
}

export async function createCheckoutInvoice(
  session: CheckoutSession,
  cart: Array<{ productId: string; quantity: number; unitPrice: number; unitCurrency: string }>,
) {
  const data = await apiPost<InvoiceResponse, unknown>('/api/checkout/invoice', {
    cart,
    paymentMethod: session.paymentMethod,
    mode: session.mode,
  })
  return normalizeInvoice(data)
}

export async function fetchInvoice(invoiceId: string) {
  const data = await apiGet<InvoiceResponse>(`/api/checkout/invoice/${invoiceId}`)
  return normalizeInvoice(data)
}

export async function fetchOrder(orderId: string): Promise<OrderViewModel> {
  const data = await apiGet<{ id?: string; status?: string; delivery?: string }>(`/api/orders/${orderId}`)
  return {
    orderId: String(data.id ?? orderId),
    status: String(data.status ?? 'unknown'),
    delivery: data.delivery,
    raw: data,
  }
}

export async function fetchPufferPosition(): Promise<StakePosition> {
  const data = await apiGet<{
    rate?: { pufEthPerEth?: string; ethPerPufEth?: string }
    protocolTvl?: { totalTvlUsd?: string; stakingApy?: string }
  }>('/api/puffer/overview')
  return {
    pufEthPerEth: String(data.rate?.pufEthPerEth ?? '--'),
    ethPerPufEth: String(data.rate?.ethPerPufEth ?? '--'),
    protocolTvl: String(data.protocolTvl?.totalTvlUsd ?? '--'),
    stakingApy: data.protocolTvl?.stakingApy,
  }
}

export async function fetchSwapQuote(payload: {
  fromToken: string
  toToken: string
  amount: string
  walletAddress?: string
}): Promise<SwapQuote> {
  return apiPost<SwapQuote, typeof payload>('/api/swap/quote', payload)
}
