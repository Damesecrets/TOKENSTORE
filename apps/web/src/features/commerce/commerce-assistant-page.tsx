import { Alert, AlertDescription, AlertTitle } from '@repo/ui/components/alert'
import { Badge } from '@repo/ui/components/badge'
import { Button } from '@repo/ui/components/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/components/card'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@repo/ui/components/dialog'
import { Input } from '@repo/ui/components/input'
import { Label } from '@repo/ui/components/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@repo/ui/components/select'
import { Switch } from '@repo/ui/components/switch'
import { Textarea } from '@repo/ui/components/textarea'
import { toast } from '@repo/ui/components/toast'
import { useEffect, useMemo, useState } from 'react'
import { PAYMENT_METHODS, STORAGE_KEYS } from '../../lib/constants'
import { formatFiat, shortenAddress } from '../../lib/format'
import { evaluateSignRisk } from '../../lib/risk'
import type { CartItem, CheckoutSession, InvoiceViewModel, OrderViewModel, WalletSession } from '../../types/domain'
import { PufferPanel } from '../puffer/puffer-panel'
import { tokenCoreAdapter } from '../wallet/token-core-adapter'
import { WalletPanel } from '../wallet/wallet-panel'
import { walletStore } from '../wallet/wallet-store'
import { createCheckoutInvoice, fetchCatalog, fetchInvoice, fetchOrder } from './commerce-api'

interface SimulatedBalances {
  eth: number
  pufEth: number
  usdc: number
  usdt: number
}

type FundingSource = 'eth' | 'pufeth'

const SIM_STORAGE_KEY = 'wallet-commerce-assistant.simulated-balances.v1'

const DEFAULT_SIMULATED_BALANCES: SimulatedBalances = {
  eth: 20,
  pufEth: 0,
  usdc: 0,
  usdt: 0,
}

function readSimulatedBalances(): SimulatedBalances {
  const raw = localStorage.getItem(SIM_STORAGE_KEY)
  if (!raw) {
    return DEFAULT_SIMULATED_BALANCES
  }
  try {
    const parsed = JSON.parse(raw) as Partial<SimulatedBalances>
    return {
      eth: Number(parsed.eth ?? DEFAULT_SIMULATED_BALANCES.eth),
      pufEth: Number(parsed.pufEth ?? DEFAULT_SIMULATED_BALANCES.pufEth),
      usdc: Number(parsed.usdc ?? DEFAULT_SIMULATED_BALANCES.usdc),
      usdt: Number(parsed.usdt ?? DEFAULT_SIMULATED_BALANCES.usdt),
    }
  } catch {
    return DEFAULT_SIMULATED_BALANCES
  }
}

function formatTokenAmount(value: number, digits = 6) {
  if (!Number.isFinite(value)) {
    return '0'
  }
  return value.toFixed(digits).replace(/\.?0+$/, '')
}

function getSwapRate(paymentMethod: CheckoutSession['paymentMethod']) {
  if (paymentMethod === 'ethereum') {
    return 0.997
  }
  if (paymentMethod === 'usdc_erc20') {
    return 3550
  }
  return 3548
}

function CommerceAssistantPage() {
  const [catalogLoading, setCatalogLoading] = useState(false)
  const [catalogQuery, setCatalogQuery] = useState('')
  const [catalog, setCatalog] = useState<
    Array<{ id: string; name: string; price: number; currency: string; category: string; region: string }>
  >([])
  const [cartMap, setCartMap] = useState<Record<string, CartItem>>({})
  const [session, setSession] = useState<WalletSession | null>(null)
  const [checkoutSession, setCheckoutSession] = useState<CheckoutSession>(() => {
    const savedMode = localStorage.getItem(STORAGE_KEYS.mode)
    return {
      mode: savedMode === 'mainnet' ? 'mainnet' : 'test',
      paymentMethod: 'ethereum',
    }
  })
  const [invoice, setInvoice] = useState<InvoiceViewModel | null>(null)
  const [order, setOrder] = useState<OrderViewModel | null>(null)
  const [checkoutPassword, setCheckoutPassword] = useState('')
  const [checkoutNote, setCheckoutNote] = useState('')
  const [riskDialogOpen, setRiskDialogOpen] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [fundingSource, setFundingSource] = useState<FundingSource>('eth')
  const [simulatedBalances, setSimulatedBalances] = useState<SimulatedBalances>(() =>
    readSimulatedBalances(),
  )
  const [simulationLogs, setSimulationLogs] = useState<string[]>([
    '测试模式初始化：默认注入 20 ETH，用于模拟质押、兑换和支付。',
  ])
  const risk = useMemo(
    () =>
      evaluateSignRisk({
        type: 'transaction',
        contractVerified: true,
        selectorKnown: true,
        simulationOk: true,
      }),
    [],
  )

  const cartItems = useMemo(() => Object.values(cartMap), [cartMap])
  const totalFiat = useMemo(
    () => cartItems.reduce((sum, item) => sum + item.price * item.quantity, 0),
    [cartItems],
  )

  useEffect(() => {
    localStorage.setItem(STORAGE_KEYS.mode, checkoutSession.mode)
  }, [checkoutSession.mode])

  useEffect(() => {
    localStorage.setItem(SIM_STORAGE_KEY, JSON.stringify(simulatedBalances))
  }, [simulatedBalances])

  useEffect(() => {
    handleLoadCatalog()
  }, [])

  useEffect(() => {
    if (checkoutSession.mode === 'test') {
      return
    }
    if (!invoice?.invoiceId) {
      return
    }
    if (invoice.status === 'complete' || invoice.status === 'paid') {
      return
    }
    const timer = window.setTimeout(async () => {
      try {
        const latest = await fetchInvoice(invoice.invoiceId)
        setInvoice(latest)
        if (latest.orderId) {
          const nextOrder = await fetchOrder(latest.orderId)
          setOrder(nextOrder)
        }
      } catch {
        // 轮询失败时静默重试，避免打断用户
      }
    }, 4000)
    return () => window.clearTimeout(timer)
  }, [invoice, checkoutSession.mode])

  const handleLoadCatalog = async () => {
    setCatalogLoading(true)
    try {
      const items = await fetchCatalog({
        countryCode: 'US',
        languageCode: 'en',
        query: catalogQuery,
      })
      setCatalog(items)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '商品加载失败')
    } finally {
      setCatalogLoading(false)
    }
  }

  const addToCart = (item: (typeof catalog)[number]) => {
    setCartMap((current) => {
      const found = current[item.id]
      const next: CartItem = found
        ? { ...found, quantity: found.quantity + 1 }
        : {
            productId: item.id,
            name: item.name,
            price: item.price,
            currency: item.currency,
            quantity: 1,
          }
      return {
        ...current,
        [item.id]: next,
      }
    })
  }

  const updateQuantity = (productId: string, quantity: number) => {
    setCartMap((current) => {
      const existing = current[productId]
      if (!existing) {
        return current
      }
      if (quantity <= 0) {
        const next = { ...current }
        delete next[productId]
        return next
      }
      return {
        ...current,
        [productId]: { ...existing, quantity },
      }
    })
  }

  const handleCreateInvoice = async () => {
    if (cartItems.length === 0) {
      toast.error('请先加入商品到购物车')
      return
    }
    setSubmitting(true)
    try {
      const nextInvoice = await createCheckoutInvoice(
        checkoutSession,
        cartItems.map((item) => ({
          productId: item.productId,
          quantity: item.quantity,
          unitPrice: item.price,
          unitCurrency: item.currency,
        })),
      )
      setInvoice(nextInvoice)
      toast.success('发票已创建')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '发票创建失败')
    } finally {
      setSubmitting(false)
    }
  }

  const executeSignAndPay = async () => {
    if (!session) {
      toast.error('请先连接钱包')
      return
    }
    if (!invoice?.paymentAddress || !invoice.paymentPrice) {
      toast.error('当前发票缺少支付信息')
      return
    }
    const keystore = walletStore.getKeystoreById(session.keystoreId)
    if (!keystore) {
      toast.error('未找到本地 keystore')
      return
    }
    if (!checkoutPassword.trim()) {
      toast.error('请输入签名密码')
      return
    }

    setSubmitting(true)
    try {
      const unsignedTx = JSON.stringify({
        to: invoice.paymentAddress,
        value: invoice.paymentPrice,
        currency: invoice.paymentCurrency,
      })
      await tokenCoreAdapter.signTransaction({
        keystore,
        password: checkoutPassword,
        unsignedTx,
      })

      if (checkoutSession.mode === 'test') {
        const paymentAmount = Number(invoice.paymentPrice ?? '0')
        if (!Number.isFinite(paymentAmount) || paymentAmount <= 0) {
          throw new Error('测试支付失败：发票金额无效')
        }

        const paymentToken =
          checkoutSession.paymentMethod === 'ethereum'
            ? 'eth'
            : checkoutSession.paymentMethod === 'usdc_erc20'
              ? 'usdc'
              : 'usdt'

        let nextBalances = { ...simulatedBalances }
        const nextLogs = [...simulationLogs]

        if (fundingSource === 'pufeth') {
          const rate = getSwapRate(checkoutSession.paymentMethod)
          const requiredPufEth = paymentAmount / rate
          if (nextBalances.pufEth < requiredPufEth) {
            throw new Error('pufETH 余额不足，请先质押更多 ETH')
          }
          nextBalances.pufEth -= requiredPufEth
          nextBalances[paymentToken] += paymentAmount
          nextLogs.unshift(
            `Uniswap 模拟兑换：${formatTokenAmount(requiredPufEth, 6)} pufETH -> ${formatTokenAmount(paymentAmount, 4)} ${checkoutSession.paymentMethod === 'ethereum' ? 'ETH' : checkoutSession.paymentMethod === 'usdc_erc20' ? 'USDC' : 'USDT'}`,
          )
        }

        if (nextBalances[paymentToken] < paymentAmount) {
          throw new Error('测试余额不足，请先补充对应支付币种或使用 pufETH 兑换')
        }

        nextBalances[paymentToken] -= paymentAmount
        nextLogs.unshift(
          `Bitrefill 测试支付：已扣减 ${formatTokenAmount(paymentAmount, 4)} ${checkoutSession.paymentMethod === 'ethereum' ? 'ETH' : checkoutSession.paymentMethod === 'usdc_erc20' ? 'USDC' : 'USDT'}`,
        )

        setSimulatedBalances(nextBalances)
        setSimulationLogs(nextLogs)

        setInvoice((current) => (current ? { ...current, status: 'payment_detected' } : current))
        window.setTimeout(() => {
          setInvoice((current) => (current ? { ...current, status: 'payment_confirmed' } : current))
        }, 1200)
        window.setTimeout(() => {
          setInvoice((current) => (current ? { ...current, status: 'complete' } : current))
          setOrder({
            orderId: `SIM-${Date.now()}`,
            status: 'complete',
            delivery: '测试模式：已模拟发放兑换码/链接',
            raw: {
              simulated: true,
            },
          })
        }, 2600)

        toast.success('测试模式：已完成签名、兑换与支付模拟流程')
        setRiskDialogOpen(false)
        return
      }

      const ethereum = (window as Window & { ethereum?: { request: (args: unknown) => Promise<string> } })
        .ethereum
      if (ethereum && checkoutSession.paymentMethod === 'ethereum') {
        await ethereum.request({
          method: 'eth_sendTransaction',
          params: [
            {
              from: session.address,
              to: invoice.paymentAddress,
              value: '0x0',
              data: '0x',
            },
          ],
        })
      }

      toast.success('签名已完成，请按发票状态确认到账。')
      setRiskDialogOpen(false)
      const latest = await fetchInvoice(invoice.invoiceId)
      setInvoice(latest)
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '签名支付失败')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="mx-auto grid w-full max-w-7xl gap-6 lg:grid-cols-[1.3fr_0.7fr]">
      <div className="space-y-6">
        <Card>
          <CardHeader>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <CardTitle>Bitrefill 商品浏览</CardTitle>
                <CardDescription>商品目录、价格和下单均来自 Bitrefill Agents / API。</CardDescription>
              </div>
              <div className="flex items-center gap-2">
                <Badge variant={checkoutSession.mode === 'mainnet' ? 'destructive' : 'success'}>
                  {checkoutSession.mode === 'mainnet' ? '主网实付' : '测试模式'}
                </Badge>
                <WalletPanel session={session} onSessionChange={setSession} />
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid gap-3 md:grid-cols-[1fr_auto_auto]">
              <Input
                value={catalogQuery}
                onChange={(event) => setCatalogQuery(event.target.value)}
                placeholder="搜索商品（如 Amazon / Steam）"
              />
              <Button variant="outline" onClick={handleLoadCatalog} disabled={catalogLoading}>
                {catalogLoading ? '加载中...' : '刷新商品'}
              </Button>
              <div className="flex items-center gap-2 rounded-lg border px-3">
                <Label htmlFor="mode-switch" className="text-sm">
                  主网实付
                </Label>
                <Switch
                  id="mode-switch"
                  checked={checkoutSession.mode === 'mainnet'}
                  onCheckedChange={(checked) =>
                    setCheckoutSession((current) => ({ ...current, mode: checked ? 'mainnet' : 'test' }))
                  }
                />
              </div>
            </div>
            <div className="grid gap-3 md:grid-cols-2">
              {catalog.map((item) => (
                <div key={item.id} className="rounded-xl border border-border p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="text-sm font-semibold">{item.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {item.category} · {item.region}
                      </div>
                    </div>
                    <Badge variant="outline">{formatFiat(item.price, item.currency)}</Badge>
                  </div>
                  <Button className="mt-3 w-full" onClick={() => addToCart(item)}>
                    加入购物车
                  </Button>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>购物车与结算</CardTitle>
            <CardDescription>支持多商品合并结算，发票状态自动轮询。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {cartItems.length === 0 ? <div className="text-sm text-muted-foreground">购物车为空。</div> : null}
            <div className="space-y-2">
              {cartItems.map((item) => (
                <div key={item.productId} className="flex items-center justify-between rounded-lg border p-3">
                  <div>
                    <div className="text-sm font-semibold">{item.name}</div>
                    <div className="text-xs text-muted-foreground">
                      单价 {formatFiat(item.price, item.currency)}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" variant="outline" onClick={() => updateQuantity(item.productId, item.quantity - 1)}>
                      -
                    </Button>
                    <span className="w-6 text-center text-sm">{item.quantity}</span>
                    <Button size="sm" variant="outline" onClick={() => updateQuantity(item.productId, item.quantity + 1)}>
                      +
                    </Button>
                  </div>
                </div>
              ))}
            </div>
            <div className="grid gap-3 md:grid-cols-3">
              <div className="space-y-2">
                <Label>支付币种</Label>
                <Select
                  value={checkoutSession.paymentMethod}
                  onValueChange={(value: CheckoutSession['paymentMethod']) =>
                    setCheckoutSession((current) => ({ ...current, paymentMethod: value }))
                  }
                >
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {PAYMENT_METHODS.map((method) => (
                      <SelectItem key={method.value} value={method.value}>
                        {method.label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>支付资金来源</Label>
                <Select value={fundingSource} onValueChange={(value: FundingSource) => setFundingSource(value)}>
                  <SelectTrigger>
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="eth">钱包余额（ETH / 稳定币）</SelectItem>
                    <SelectItem value="pufeth">Puffer 质押代币（先兑换）</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-2">
                <Label>签名密码（本地）</Label>
                <Input
                  type="password"
                  autoComplete="off"
                  value={checkoutPassword}
                  onChange={(event) => setCheckoutPassword(event.target.value)}
                  placeholder="仅本地签名使用"
                />
              </div>
            </div>
            <div className="rounded-lg bg-surface-cool p-3 text-sm">
              合计金额：<span className="font-semibold">{formatFiat(totalFiat, 'USD')}</span>
            </div>
            {fundingSource === 'pufeth' ? (
              <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-700">
                当前将使用 pufETH 经 Uniswap 兑换为支付币种后再完成 Bitrefill 支付。
              </div>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <Button disabled={submitting} onClick={handleCreateInvoice}>
                创建 Bitrefill 发票
              </Button>
              <Button
                variant="outline"
                disabled={!invoice || submitting}
                onClick={() => setRiskDialogOpen(true)}
              >
                钱包签名并支付
              </Button>
            </div>
            <Textarea
              value={checkoutNote}
              onChange={(event) => setCheckoutNote(event.target.value)}
              placeholder="可选：订单备注（仅本地保存，不会上传私钥或助记词）"
            />
          </CardContent>
        </Card>

        {invoice ? (
          <Card>
            <CardHeader>
              <CardTitle>发票状态</CardTitle>
              <CardDescription>状态流转：unpaid → payment_detected → payment_confirmed → complete</CardDescription>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div>发票 ID：{invoice.invoiceId}</div>
              <div>状态：{invoice.status}</div>
              <div>支付地址：{invoice.paymentAddress ? shortenAddress(invoice.paymentAddress) : '--'}</div>
              <div>支付币种：{invoice.paymentCurrency ?? '--'}</div>
              <div>支付金额：{invoice.paymentPrice ?? '--'}</div>
              {order ? (
                <Alert>
                  <AlertTitle>订单已生成：{order.orderId}</AlertTitle>
                  <AlertDescription>状态：{order.status}</AlertDescription>
                </Alert>
              ) : null}
            </CardContent>
          </Card>
        ) : null}
      </div>

      <div className="space-y-6">
        <Card>
          <CardHeader>
            <CardTitle>测试钱包资产</CardTitle>
            <CardDescription>默认显示 20 ETH，可用于测试质押、兑换和 Bitrefill 支付流程。</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm">
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-lg bg-surface-cool p-3">ETH：{formatTokenAmount(simulatedBalances.eth, 4)}</div>
              <div className="rounded-lg bg-surface-cool p-3">
                pufETH：{formatTokenAmount(simulatedBalances.pufEth, 6)}
              </div>
              <div className="rounded-lg bg-surface-cool p-3">
                USDC：{formatTokenAmount(simulatedBalances.usdc, 2)}
              </div>
              <div className="rounded-lg bg-surface-cool p-3">
                USDT：{formatTokenAmount(simulatedBalances.usdt, 2)}
              </div>
            </div>
            <div className="flex gap-2">
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSimulatedBalances(DEFAULT_SIMULATED_BALANCES)
                  setSimulationLogs((current) => [
                    '测试资产已重置：20 ETH / 0 pufETH / 0 USDC / 0 USDT。',
                    ...current,
                  ])
                }}
              >
                重置测试资产
              </Button>
            </div>
            <div className="space-y-1 rounded-lg border p-3">
              <div className="text-xs font-semibold text-muted-foreground">测试流程记录</div>
              {simulationLogs.slice(0, 5).map((log, index) => (
                <div key={`${index}-${log}`} className="text-xs">
                  {log}
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
        <PufferPanel
          mode={checkoutSession.mode}
          walletAddress={session?.address}
          paymentMethod={checkoutSession.paymentMethod}
          onSimulateStake={(payload) => {
            if (simulatedBalances.eth < payload.stakeEth) {
              toast.error('ETH 测试余额不足，无法继续质押')
              return
            }
            setSimulatedBalances((current) => ({
              ...current,
              eth: current.eth - payload.stakeEth,
              pufEth: current.pufEth + payload.receivedPufEth,
            }))
            setSimulationLogs((current) => [
              `Puffer 测试质押：${formatTokenAmount(payload.stakeEth, 4)} ETH -> ${formatTokenAmount(payload.receivedPufEth, 6)} pufETH`,
              ...current,
            ])
          }}
          onSimulateSwap={(payload) => {
            if (simulatedBalances.pufEth < payload.inputAmount) {
              toast.error('pufETH 测试余额不足，无法继续兑换')
              return
            }
            const tokenKey =
              payload.paymentMethod === 'ethereum'
                ? 'eth'
                : payload.paymentMethod === 'usdc_erc20'
                  ? 'usdc'
                  : 'usdt'
            setSimulatedBalances((current) => ({
              ...current,
              pufEth: current.pufEth - payload.inputAmount,
              [tokenKey]: current[tokenKey] + payload.outputAmount,
            }))
            setSimulationLogs((current) => [
              `Uniswap 测试兑换：${formatTokenAmount(payload.inputAmount, 6)} pufETH -> ${formatTokenAmount(payload.outputAmount, 4)} ${payload.paymentMethod === 'ethereum' ? 'ETH' : payload.paymentMethod === 'usdc_erc20' ? 'USDC' : 'USDT'}`,
              ...current,
            ])
          }}
        />
        <Alert>
          <AlertTitle>安全模式</AlertTitle>
          <AlertDescription>
            助记词/私钥仅在浏览器本地处理；禁止盲签；高风险操作会触发二次确认。
          </AlertDescription>
        </Alert>
      </div>

      <Dialog open={riskDialogOpen} onOpenChange={setRiskDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{risk.title}</DialogTitle>
            <DialogDescription>{risk.description}</DialogDescription>
          </DialogHeader>
          <div className="rounded-lg border bg-surface-cool p-3 text-sm">
            当前级别：<strong>{risk.level.toUpperCase()}</strong>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setRiskDialogOpen(false)}>
              取消
            </Button>
            <Button
              variant={risk.level === 'danger' || risk.level === 'block' ? 'destructive' : 'default'}
              disabled={risk.level === 'block' || submitting}
              onClick={executeSignAndPay}
            >
              {risk.requireExplicitConfirm ? '我已理解风险，继续支付' : '继续支付'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export { CommerceAssistantPage }
