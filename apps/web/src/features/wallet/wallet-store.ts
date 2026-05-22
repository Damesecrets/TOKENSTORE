import { STORAGE_KEYS } from '../../lib/constants'
import type { KeystoreMeta, WalletSession } from '../../types/domain'

interface PersistedWalletRecord {
  meta: KeystoreMeta
  keystore: string
}

function safeJsonParse<T>(value: string | null, fallback: T): T {
  if (!value) {
    return fallback
  }
  try {
    return JSON.parse(value) as T
  } catch {
    return fallback
  }
}

function readRecords(): PersistedWalletRecord[] {
  return safeJsonParse<PersistedWalletRecord[]>(
    localStorage.getItem(STORAGE_KEYS.keystores),
    [],
  )
}

function writeRecords(records: PersistedWalletRecord[]) {
  localStorage.setItem(STORAGE_KEYS.keystores, JSON.stringify(records))
}

export const walletStore = {
  listMetas(): KeystoreMeta[] {
    return readRecords().map((record) => record.meta)
  },

  getKeystoreById(id: string): string | undefined {
    return readRecords().find((record) => record.meta.id === id)?.keystore
  },

  save(record: PersistedWalletRecord) {
    const records = readRecords().filter((current) => current.meta.id !== record.meta.id)
    records.unshift(record)
    writeRecords(records)
  },

  remove(id: string) {
    writeRecords(readRecords().filter((record) => record.meta.id !== id))
  },

  toSession(input: { id: string; address: string; mode: 'tokencore' | 'mock' }): WalletSession {
    return {
      keystoreId: input.id,
      address: input.address,
      unlockedAt: new Date().toISOString(),
      mode: input.mode,
    }
  },
}
