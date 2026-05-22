import initTcxWasm, {
  create_keystore,
  derive_accounts,
  export_mnemonic,
  sign_message,
  sign_tx,
} from '@consenlabs/tcx-wasm'

interface AccountResponse {
  address: string
  chain: string
  derivationPath: string
}

export interface TokenCoreManagedWallet {
  id: string
  address: string
  keystore: string
  mnemonic?: string
}

function randomId() {
  return `${Date.now()}-${Math.random().toString(16).slice(2)}`
}

function ensureString(value: unknown): string {
  return typeof value === 'string' ? value : String(value ?? '')
}

function parseAccountList(raw: string): AccountResponse[] {
  const parsed = JSON.parse(raw) as AccountResponse[]
  if (!Array.isArray(parsed) || parsed.length === 0) {
    throw new Error('Token Core 未返回可用地址')
  }
  return parsed
}

function deriveEthAddress(keystoreJson: string, key: string) {
  const accountsRaw = derive_accounts(
    JSON.stringify({
      keystoreJson,
      key,
      derivations: [
        {
          chain: 'ETHEREUM',
          derivationPath: "m/44'/60'/0'/0/0",
          chainId: '1',
          network: 'MAINNET',
        },
      ],
    }),
  )
  const accounts = parseAccountList(accountsRaw)
  const first = accounts[0]
  if (!first?.address) {
    throw new Error('Token Core 未返回 ETH 地址')
  }
  return first.address
}

class TokenCoreAdapter {
  private initialized = false

  private async ensureReady() {
    if (this.initialized) {
      return
    }
    await initTcxWasm()
    this.initialized = true
  }

  async createWallet(password: string): Promise<TokenCoreManagedWallet> {
    await this.ensureReady()
    const keystore = create_keystore(
      JSON.stringify({
        password,
        network: 'MAINNET',
      }),
    )
    const address = deriveEthAddress(keystore, password)
    const mnemonicRaw = export_mnemonic(
      JSON.stringify({
        keystoreJson: keystore,
        key: password,
      }),
    )
    const mnemonic = JSON.parse(mnemonicRaw)?.mnemonic as string | undefined
    return {
      id: randomId(),
      address,
      keystore,
      mnemonic,
    }
  }

  async importWallet(input: { password: string; mnemonic?: string; privateKey?: string }) {
    await this.ensureReady()
    if (!input.mnemonic?.trim()) {
      throw new Error('当前 Token Core WASM 接口仅支持助记词导入，请输入助记词')
    }
    const keystore = create_keystore(
      JSON.stringify({
        password: input.password,
        mnemonic: input.mnemonic.trim(),
        network: 'MAINNET',
      }),
    )
    const address = deriveEthAddress(keystore, input.password)
    return {
      id: randomId(),
      address,
      keystore,
    }
  }

  async signMessage(input: { keystore: string; password: string; message: string }) {
    await this.ensureReady()
    const signatureRaw = sign_message(
      JSON.stringify({
        keystoreJson: input.keystore,
        key: input.password,
        chain: 'ETHEREUM',
        derivationPath: "m/44'/60'/0'/0/0",
        input: {
          message: input.message,
          signatureType: 'PersonalSign',
        },
      }),
    )
    const parsed = JSON.parse(signatureRaw) as { signature?: string }
    if (!parsed.signature) {
      throw new Error('Token Core 消息签名失败')
    }
    return { signature: parsed.signature }
  }

  async signTransaction(input: { keystore: string; password: string; unsignedTx: string }) {
    await this.ensureReady()
    let txData: { to?: string; value?: string } = {}
    try {
      txData = JSON.parse(input.unsignedTx) as { to?: string; value?: string }
    } catch {
      txData = {}
    }
    const to = txData.to?.trim()
    if (!to) {
      throw new Error('交易签名失败：缺少目标地址')
    }
    const value = ensureString(txData.value ?? '0')
    const signedRaw = sign_tx(
      JSON.stringify({
        keystoreJson: input.keystore,
        key: input.password,
        derivationPath: "m/44'/60'/0'/0/0",
        input: {
          nonce: '0',
          gasPrice: '1000000000',
          gasLimit: '21000',
          to,
          value,
          chainId: '1',
        },
      }),
    )
    const parsed = JSON.parse(signedRaw) as { signature?: string; txHash?: string }
    if (!parsed.signature) {
      throw new Error('Token Core 交易签名失败')
    }
    return { signedTx: parsed.signature, txHash: parsed.txHash }
  }

  async getMode(): Promise<'tokencore' | 'mock'> {
    await this.ensureReady()
    return 'tokencore'
  }
}

export const tokenCoreAdapter = new TokenCoreAdapter()
