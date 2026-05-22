export const STORAGE_KEYS = {
  keystores: 'wallet-commerce-assistant.keystores.v1',
  mode: 'wallet-commerce-assistant.mode.v1',
}

export const PAYMENT_METHODS = [
  { value: 'ethereum', label: 'Ethereum (ETH)' },
  { value: 'usdc_erc20', label: 'USDC (ERC20)' },
  { value: 'usdt_erc20', label: 'USDT (ERC20)' },
] as const

export const SERVERLESS_BASE_URL =
  import.meta.env.VITE_SERVERLESS_BASE_URL?.trim() || 'http://localhost:3000'

export const TOKEN_CORE_PACKAGES = ['@consenlabs/tcx-wasm', '@imtoken/tcx-wasm', 'tcx-wasm'] as const
