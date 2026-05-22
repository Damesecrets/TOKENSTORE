function requireEnv(name: string): string {
  const value = process.env[name]
  if (!value) {
    throw new Error(`Missing required environment variable: ${name}`)
  }
  return value
}

function optionalEnv(name: string, fallback = ''): string {
  return process.env[name] ?? fallback
}

export const serverEnv = {
  bitrefillBaseUrl: optionalEnv('BITREFILL_BASE_URL', 'https://api.bitrefill.com'),
  bitrefillApiKey: optionalEnv('BITREFILL_API_KEY'),
  bitrefillWebhookSecret: optionalEnv('BITREFILL_WEBHOOK_SECRET'),
  pufferBaseUrl: optionalEnv('PUFFER_BASE_URL', 'https://api-v2.puffer.fi/imtoken-hackathon'),
  uniswapAppBaseUrl: optionalEnv('UNISWAP_APP_BASE_URL', 'https://app.uniswap.org'),
  uniswapQuoteUrl: optionalEnv('UNISWAP_QUOTE_URL', 'https://interface.gateway.uniswap.org/v2/quote'),
  uniswapApiKey: optionalEnv('UNISWAP_API_KEY'),
  nodeEnv: optionalEnv('NODE_ENV', 'development'),
}

export function assertBitrefillReady() {
  if (!serverEnv.bitrefillApiKey) {
    throw new Error('BITREFILL_API_KEY is not configured on serverless runtime')
  }
}

export function requireWebhookSecret() {
  return requireEnv('BITREFILL_WEBHOOK_SECRET')
}
