export type RiskLevel = 'info' | 'warning' | 'danger' | 'block'

export interface CatalogQuery {
  countryCode?: string
  languageCode?: string
  category?: string
  query?: string
  page?: number
  pageSize?: number
}

export interface CheckoutItem {
  productId: string
  quantity: number
  unitPrice: number
  unitCurrency: string
}

export interface CreateInvoiceRequest {
  cart: CheckoutItem[]
  paymentMethod: 'ethereum' | 'usdc_erc20' | 'usdt_erc20'
  email?: string
  mode: 'test' | 'mainnet'
}

export interface SwapQuoteRequest {
  fromToken: string
  toToken: string
  amount: string
  walletAddress?: string
}
