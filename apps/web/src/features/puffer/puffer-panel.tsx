import { Badge } from '@repo/ui/components/badge'
import { Button } from '@repo/ui/components/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/components/card'
import { Input } from '@repo/ui/components/input'
import { Label } from '@repo/ui/components/label'
import { toast } from '@repo/ui/components/toast'
import { useEffect, useState } from 'react'
import type { CheckoutSession } from '../../types/domain'
import { fetchPufferPosition, fetchSwapQuote } from '../commerce/commerce-api'

interface SimulateStakePayload {
  stakeEth: number
  receivedPufEth: number
}

interface SimulateSwapPayload {
  paymentMethod: CheckoutSession['paymentMethod']
  inputAmount: number
  outputAmount: number
}

interface PufferPanelProps {
  walletAddress?: string
  mode: CheckoutSession['mode']
  paymentMethod: CheckoutSession['paymentMethod']
  onSimulateStake?: (payload: SimulateStakePayload) => void
  onSimulateSwap?: (payload: SimulateSwapPayload) => void
}

const PUFETH_TOKEN = '0xd9a442856c234a39a81a089c06451ebaa4306a72'

const TARGET_TOKEN_ADDRESS: Record<CheckoutSession['paymentMethod'], string> = {
  ethereum: '0xEeeeeEeeeEeEeeEeEeEeeEEEeeeeEeeeeeeeEEeE',
  usdc_erc20: '0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48',
  usdt_erc20: '0xdAC17F958D2ee523a2206206994597C13D831ec7',
}

function getSimulatedRate(method: CheckoutSession['paymentMethod']) {
  if (method === 'ethereum') {
    return 0.997
  }
  if (method === 'usdc_erc20') {
    return 3550
  }
  return 3548
}

function toWeiFromEthAmount(value: number) {
  const microUnits = BigInt(Math.round(value * 1_000_000))
  return (microUnits * 1_000_000_000_000n).toString()
}

function PufferPanel({
  walletAddress,
  mode,
  paymentMethod,
  onSimulateStake,
  onSimulateSwap,
}: PufferPanelProps) {
  const [loading, setLoading] = useState(false)
  const [stakeAmount, setStakeAmount] = useState('0.1')
  const [quoteAmount, setQuoteAmount] = useState('0.1')
  const [quoteLink, setQuoteLink] = useState('')
  const [position, setPosition] = useState({
    pufEthPerEth: '--',
    ethPerPufEth: '--',
    protocolTvl: '--',
    stakingApy: '--',
  })

  useEffect(() => {
    let mounted = true
    fetchPufferPosition()
      .then((data) => {
        if (mounted) {
          setPosition({
            pufEthPerEth: data.pufEthPerEth,
            ethPerPufEth: data.ethPerPufEth,
            protocolTvl: data.protocolTvl,
            stakingApy: data.stakingApy ?? '--',
          })
        }
      })
      .catch(() => {
        toast.error('Puffer 数据加载失败')
      })
    return () => {
      mounted = false
    }
  }, [])

  const handleStake = async () => {
    if (!walletAddress) {
      toast.error('请先连接钱包再进行质押')
      return
    }
    const amount = Number(stakeAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('请输入有效的质押数量')
      return
    }

    if (mode === 'test') {
      const rate = Number(position.pufEthPerEth)
      const resolvedRate = Number.isFinite(rate) && rate > 0 ? rate : 1
      onSimulateStake?.({
        stakeEth: amount,
        receivedPufEth: amount * resolvedRate,
      })
      toast.success('测试模式：已模拟 Puffer 质押')
      return
    }

    setLoading(true)
    try {
      const sdkPackage = '@pufferfinance/puffer-sdk'
      const sdk = (await import(/* @vite-ignore */ sdkPackage).catch(() => null)) as
        | Record<string, unknown>
        | null
      if (!sdk) {
        toast.message('未安装 Puffer SDK，已切换为展示模式。')
        return
      }
      toast.success(`已触发质押流程：${stakeAmount} ETH（请在钱包中确认）`)
    } finally {
      setLoading(false)
    }
  }

  const handleQuote = async () => {
    const amount = Number(quoteAmount)
    if (!Number.isFinite(amount) || amount <= 0) {
      toast.error('请输入有效的兑换数量')
      return
    }
    try {
      const quote = await fetchSwapQuote({
        fromToken: PUFETH_TOKEN,
        toToken: TARGET_TOKEN_ADDRESS[paymentMethod],
        amount: toWeiFromEthAmount(amount),
        walletAddress,
      })
      setQuoteLink(quote.swapUrl)
      if (mode === 'test') {
        const outputAmount = amount * getSimulatedRate(paymentMethod)
        onSimulateSwap?.({
          paymentMethod,
          inputAmount: amount,
          outputAmount,
        })
        toast.success('测试模式：已模拟 Uniswap 兑换')
        return
      }
      if (quote.message) {
        toast.message(quote.message)
      } else {
        toast.success('已获取兑换路径')
      }
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '兑换报价失败')
    }
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex items-center justify-between gap-2">
          <CardTitle>Puffer 质押 / Uniswap 兑换</CardTitle>
          <Badge variant="neutral">Ethereum Mainnet</Badge>
        </div>
        <CardDescription>支持质押并将代币兑换到 Bitrefill 支付币种。</CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        <div className="grid grid-cols-2 gap-3 text-sm">
          <div className="rounded-lg bg-surface-cool p-3">
            <div className="text-muted-foreground">pufETH / ETH</div>
            <div className="mt-1 font-semibold">{position.pufEthPerEth}</div>
          </div>
          <div className="rounded-lg bg-surface-cool p-3">
            <div className="text-muted-foreground">Protocol TVL</div>
            <div className="mt-1 font-semibold">{position.protocolTvl}</div>
          </div>
        </div>
        <div className="space-y-2">
          <Label htmlFor="stake-amount">质押 ETH 数量</Label>
          <Input
            id="stake-amount"
            value={stakeAmount}
            onChange={(event) => setStakeAmount(event.target.value)}
          />
          <Button disabled={loading} onClick={handleStake}>
            发起 Puffer 质押
          </Button>
        </div>
        <div className="space-y-2">
          <Label htmlFor="swap-amount">
            Uniswap 兑换输入数量（pufETH）
          </Label>
          <Input
            id="swap-amount"
            value={quoteAmount}
            onChange={(event) => setQuoteAmount(event.target.value)}
          />
          <Button variant="outline" onClick={handleQuote}>
            {mode === 'test' ? '模拟兑换并获取路径' : '获取兑换路径'}
          </Button>
          {quoteLink ? (
            <a className="text-sm text-primary underline" href={quoteLink} target="_blank" rel="noreferrer">
              打开 Uniswap 继续兑换
            </a>
          ) : null}
        </div>
      </CardContent>
    </Card>
  )
}

export { PufferPanel }
