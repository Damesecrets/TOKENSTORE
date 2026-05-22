import { serverEnv } from './env.js'

async function pufferGet(path: string) {
  const response = await fetch(`${serverEnv.pufferBaseUrl}${path}`)
  if (!response.ok) {
    throw new Error(`Puffer API error ${response.status}`)
  }
  return response.json()
}

export async function fetchPufferOverview() {
  const [rate, protocolTvl, vaultApy] = await Promise.all([
    pufferGet('/pufeth/rate'),
    pufferGet('/protocol/tvl'),
    pufferGet('/vaults/apy'),
  ])
  return {
    rate,
    protocolTvl,
    vaultApy,
  }
}
