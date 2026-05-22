import { TOKEN_CORE_PACKAGES } from '../../lib/constants'

interface LoadedTokenCoreModule {
  createWallet?: (input: { password: string }) => Promise<{
    id: string
    address: string
    keystore: string
    mnemonic?: string
  }>
  importWallet?: (input: {
    password: string
    mnemonic?: string
    privateKey?: string
  }) => Promise<{
    id: string
    address: string
    keystore: string
  }>
  signMessage?: (input: {
    keystore: string
    password: string
    message: string
  }) => Promise<{ signature: string }>
  signTransaction?: (input: {
    keystore: string
    password: string
    unsignedTx: string
  }) => Promise<{ signedTx: string }>
}

export interface TokenCoreManagedWallet {
  id: string
  address: string
  keystore: string
  mnemonic?: string
}

function randomHex(bytes: number): string {
  const array = new Uint8Array(bytes)
  crypto.getRandomValues(array)
  return Array.from(array, (value) => value.toString(16).padStart(2, '0')).join('')
}

async function loadTokenCore(): Promise<LoadedTokenCoreModule | null> {
  for (const packageName of TOKEN_CORE_PACKAGES) {
    try {
      const module = (await import(/* @vite-ignore */ packageName)) as LoadedTokenCoreModule
      if (module.createWallet && module.importWallet && module.signMessage) {
        return module
      }
    } catch {
      // 忽略并尝试下一个包名
    }
  }
  return null
}

class TokenCoreAdapter {
  private module: LoadedTokenCoreModule | null = null

  async ensureReady() {
    if (!this.module) {
      this.module = await loadTokenCore()
    }
    return this.module
  }

  async createWallet(password: string): Promise<TokenCoreManagedWallet> {
    const module = await this.ensureReady()
    if (module?.createWallet) {
      return module.createWallet({ password })
    }
    const address = `0x${randomHex(20)}`
    return {
      id: randomHex(16),
      address,
      keystore: JSON.stringify({
        type: 'mock',
        address,
        encryptedKey: randomHex(32),
      }),
      mnemonic: 'mock mode: 请安装 tcx-wasm 后再生成正式助记词',
    }
  }

  async importWallet(input: { password: string; mnemonic?: string; privateKey?: string }) {
    const module = await this.ensureReady()
    if (module?.importWallet) {
      return module.importWallet(input)
    }
    const address = `0x${randomHex(20)}`
    return {
      id: randomHex(16),
      address,
      keystore: JSON.stringify({
        type: 'mock',
        address,
        from: input.mnemonic ? 'mnemonic' : 'privateKey',
      }),
    }
  }

  async signMessage(input: { keystore: string; password: string; message: string }) {
    const module = await this.ensureReady()
    if (module?.signMessage) {
      return module.signMessage(input)
    }
    const suffix = btoa(input.message).slice(0, 16)
    return { signature: `0xmocksignature${suffix}` }
  }

  async signTransaction(input: { keystore: string; password: string; unsignedTx: string }) {
    const module = await this.ensureReady()
    if (module?.signTransaction) {
      return module.signTransaction(input)
    }
    return { signedTx: `0xsigned-${input.unsignedTx.slice(0, 24)}` }
  }

  async getMode(): Promise<'tokencore' | 'mock'> {
    const module = await this.ensureReady()
    return module ? 'tokencore' : 'mock'
  }
}

export const tokenCoreAdapter = new TokenCoreAdapter()
