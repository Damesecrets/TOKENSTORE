export type RiskLevel = 'info' | 'warning' | 'danger' | 'block'

export interface KeystoreMeta {
  id: string
  address: string
  label: string
  createdAt: string
  source: 'create' | 'import'
}

export interface WalletSession {
  keystoreId: string
  address: string
  unlockedAt: string
  mode: 'tokencore' | 'mock'
}

export interface CatalogItem {
  id: string
  name: string
  price: number
  currency: string
  imageUrl: string
  category: string
  region: string
  raw?: Record<string, unknown>
}

export interface CartItem {
  productId: string
  name: string
  price: number
  currency: string
  quantity: number
}

export interface InvoiceViewModel {
  invoiceId: string
  status: string
  paymentAddress?: string
  paymentCurrency?: string
  paymentPrice?: string
  orderId?: string
  raw: unknown
}

export interface OrderViewModel {
  orderId: string
  status: string
  delivery?: string
  raw: unknown
}

export interface SwapQuote {
  mode: 'api' | 'link'
  quote: unknown
  swapUrl: string
  message?: string
}

export interface StakePosition {
  pufEthPerEth: string
  ethPerPufEth: string
  protocolTvl: string
  stakingApy?: string
}

export interface CheckoutSession {
  mode: 'test' | 'mainnet'
  paymentMethod: 'ethereum' | 'usdc_erc20' | 'usdt_erc20'
}
