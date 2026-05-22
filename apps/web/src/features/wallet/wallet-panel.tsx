import { Badge } from '@repo/ui/components/badge'
import { Button } from '@repo/ui/components/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@repo/ui/components/card'
import { Input } from '@repo/ui/components/input'
import { Label } from '@repo/ui/components/label'
import { Separator } from '@repo/ui/components/separator'
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from '@repo/ui/components/sheet'
import { Textarea } from '@repo/ui/components/textarea'
import { toast } from '@repo/ui/components/toast'
import { useMemo, useState } from 'react'
import { shortenAddress } from '../../lib/format'
import type { KeystoreMeta, WalletSession } from '../../types/domain'
import { tokenCoreAdapter } from './token-core-adapter'
import { walletStore } from './wallet-store'

interface WalletPanelProps {
  onSessionChange: (session: WalletSession | null) => void
  session: WalletSession | null
}

function WalletPanel({ onSessionChange, session }: WalletPanelProps) {
  const [isOpen, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [importText, setImportText] = useState('')
  const [label, setLabel] = useState('我的钱包')
  const [signMessageText, setSignMessageText] = useState('Bitrefill checkout authorization')
  const [signatureResult, setSignatureResult] = useState('')
  const [createdMnemonic, setCreatedMnemonic] = useState('')
  const [keystoreList, setKeystoreList] = useState<KeystoreMeta[]>(() => walletStore.listMetas())
  const [loading, setLoading] = useState(false)
  const currentKeystore = useMemo(
    () => (session ? walletStore.getKeystoreById(session.keystoreId) : undefined),
    [session, keystoreList],
  )

  const refreshList = () => {
    setKeystoreList(walletStore.listMetas())
  }

  const handleCreate = async () => {
    if (!password.trim()) {
      toast.error('请先输入钱包密码')
      return
    }
    setLoading(true)
    try {
      const wallet = await tokenCoreAdapter.createWallet(password)
      const meta: KeystoreMeta = {
        id: wallet.id,
        address: wallet.address,
        label,
        source: 'create',
        createdAt: new Date().toISOString(),
      }
      walletStore.save({ meta, keystore: wallet.keystore })
      refreshList()
      const mode = await tokenCoreAdapter.getMode()
      onSessionChange(walletStore.toSession({ id: wallet.id, address: wallet.address, mode }))
      setCreatedMnemonic(wallet.mnemonic ?? '')
      toast.success('钱包创建成功')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '钱包创建失败')
    } finally {
      setLoading(false)
    }
  }

  const handleImport = async () => {
    if (!password.trim()) {
      toast.error('请先输入钱包密码')
      return
    }
    if (!importText.trim()) {
      toast.error('请输入助记词或私钥')
      return
    }
    setLoading(true)
    try {
      const words = importText.trim()
      const isMnemonic = words.split(/\s+/).length >= 12
      const wallet = await tokenCoreAdapter.importWallet({
        password,
        mnemonic: isMnemonic ? words : undefined,
        privateKey: isMnemonic ? undefined : words,
      })
      const meta: KeystoreMeta = {
        id: wallet.id,
        address: wallet.address,
        label,
        source: 'import',
        createdAt: new Date().toISOString(),
      }
      walletStore.save({ meta, keystore: wallet.keystore })
      refreshList()
      const mode = await tokenCoreAdapter.getMode()
      onSessionChange(walletStore.toSession({ id: wallet.id, address: wallet.address, mode }))
      toast.success('钱包导入成功')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '钱包导入失败')
    } finally {
      setLoading(false)
    }
  }

  const handleUnlock = async (meta: KeystoreMeta) => {
    const mode = await tokenCoreAdapter.getMode()
    onSessionChange(walletStore.toSession({ id: meta.id, address: meta.address, mode }))
    toast.success('钱包已切换')
  }

  const handleLock = () => {
    onSessionChange(null)
    toast.success('钱包已锁定')
  }

  const handleSignMessage = async () => {
    if (!session || !currentKeystore) {
      toast.error('请先解锁钱包')
      return
    }
    if (!password.trim()) {
      toast.error('签名前请输入密码')
      return
    }
    setLoading(true)
    try {
      const signed = await tokenCoreAdapter.signMessage({
        keystore: currentKeystore,
        password,
        message: signMessageText,
      })
      setSignatureResult(signed.signature)
      toast.success('签名完成')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : '签名失败')
    } finally {
      setLoading(false)
    }
  }

  const modeLabel = session?.mode === 'tokencore' ? 'Token Core' : session?.mode === 'mock' ? 'Mock' : '未连接'

  return (
    <Sheet open={isOpen} onOpenChange={setOpen}>
      <SheetTrigger asChild>
        <Button variant="outline">{session ? shortenAddress(session.address) : '连接钱包'}</Button>
      </SheetTrigger>
      <SheetContent className="w-[96vw] overflow-y-auto sm:max-w-lg">
        <SheetHeader>
          <SheetTitle>钱包中心</SheetTitle>
          <SheetDescription>使用 Token Core 管理 Keystore、签名和链上交易。</SheetDescription>
          <div className="flex items-center gap-2">
            <Badge variant={session ? 'success' : 'neutral'}>{session ? '已解锁' : '已锁定'}</Badge>
            <Badge variant="outline">{modeLabel}</Badge>
          </div>
        </SheetHeader>

        <div className="grid gap-4 p-density-comfortable-x pb-6">
          <Card>
            <CardHeader>
              <CardTitle>创建/导入钱包</CardTitle>
              <CardDescription>助记词和私钥仅在本地处理，不会上传到服务器。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <div className="space-y-2">
                <Label htmlFor="wallet-label">钱包名称</Label>
                <Input
                  id="wallet-label"
                  value={label}
                  onChange={(event) => setLabel(event.target.value)}
                  placeholder="例如：支付钱包"
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="wallet-password">钱包密码</Label>
                <Input
                  id="wallet-password"
                  type="password"
                  autoComplete="off"
                  value={password}
                  onChange={(event) => setPassword(event.target.value)}
                  placeholder="输入强密码"
                />
              </div>
              <div className="grid grid-cols-2 gap-2">
                <Button disabled={loading} onClick={handleCreate}>
                  创建钱包
                </Button>
                <Button disabled={loading} variant="outline" onClick={handleImport}>
                  导入钱包
                </Button>
              </div>
              <Textarea
                autoComplete="off"
                value={importText}
                onChange={(event) => setImportText(event.target.value)}
                placeholder="导入助记词（12/15/18/21/24词）"
              />
              <div className="text-xs text-muted-foreground">
                当前 tcx-wasm 接口使用助记词导入；若输入私钥会被安全拒绝。
              </div>
              {createdMnemonic ? (
                <div className="rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-700">
                  助记词（仅展示一次）：{createdMnemonic}
                </div>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>已保存钱包</CardTitle>
              <CardDescription>选择一个钱包用于支付签名。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {keystoreList.length === 0 ? (
                <div className="text-sm text-muted-foreground">暂无钱包，请先创建或导入。</div>
              ) : null}
              {keystoreList.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border border-border p-3"
                >
                  <div>
                    <div className="text-sm font-semibold">{item.label}</div>
                    <div className="text-xs text-muted-foreground">{shortenAddress(item.address)}</div>
                  </div>
                  <Button variant="outline" size="sm" onClick={() => handleUnlock(item)}>
                    切换
                  </Button>
                </div>
              ))}
              {session ? (
                <Button variant="destructive" onClick={handleLock}>
                  锁定钱包
                </Button>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>消息签名</CardTitle>
              <CardDescription>用于登录授权或支付确认的签名演示。</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              <Textarea
                value={signMessageText}
                onChange={(event) => setSignMessageText(event.target.value)}
              />
              <Button disabled={loading} onClick={handleSignMessage}>
                发起签名
              </Button>
              {signatureResult ? (
                <>
                  <Separator />
                  <div className="break-all rounded-lg bg-surface-cool p-3 text-xs">{signatureResult}</div>
                </>
              ) : null}
            </CardContent>
          </Card>
        </div>
      </SheetContent>
    </Sheet>
  )
}

export { WalletPanel }
