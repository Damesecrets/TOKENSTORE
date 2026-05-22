import { serverEnv } from './env.js'
import type { SwapQuoteRequest } from './types.js'

export async function fetchUniswapQuote(payload: SwapQuoteRequest) {
  const hasApiKey = Boolean(serverEnv.uniswapApiKey)
  if (!hasApiKey) {
    return {
      mode: 'link',
      quote: null,
      swapUrl: `${serverEnv.uniswapAppBaseUrl}/#/swap?inputCurrency=${payload.fromToken}&outputCurrency=${payload.toToken}`,
      message: 'UNISWAP_API_KEY 未配置，返回官方兑换链接模式。',
    }
  }

  const response = await fetch(serverEnv.uniswapQuoteUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-api-key': serverEnv.uniswapApiKey,
    },
    body: JSON.stringify({
      type: 'EXACT_INPUT',
      tokenInChainId: 1,
      tokenOutChainId: 1,
      tokenIn: payload.fromToken,
      tokenOut: payload.toToken,
      amount: payload.amount,
      recipient: payload.walletAddress,
      slippageTolerance: '0.005',
    }),
  })

  if (!response.ok) {
    throw new Error(`Uniswap quote failed with status ${response.status}`)
  }

  const data = await response.json()
  return {
    mode: 'api',
    quote: data,
    swapUrl: `${serverEnv.uniswapAppBaseUrl}/#/swap?inputCurrency=${payload.fromToken}&outputCurrency=${payload.toToken}`,
  }
}
