export function formatFiat(amount: number, currency = 'USD'): string {
  return new Intl.NumberFormat('zh-CN', {
    style: 'currency',
    currency,
    maximumFractionDigits: 2,
  }).format(amount)
}

export function shortenAddress(address: string): string {
  if (address.length < 12) {
    return address
  }
  return `${address.slice(0, 6)}...${address.slice(-4)}`
}
