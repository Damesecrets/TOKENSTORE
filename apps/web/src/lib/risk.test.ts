import { describe, expect, it } from 'vitest'
import { evaluateSignRisk } from './risk'

describe('evaluateSignRisk', () => {
  it('should return danger for unlimited permit2', () => {
    const result = evaluateSignRisk({
      type: 'permit2',
      amount: '0xffffffffffffffffffff',
    })
    expect(result.level).toBe('danger')
    expect(result.requireExplicitConfirm).toBe(true)
  })

  it('should return warning for unverified contract', () => {
    const result = evaluateSignRisk({
      type: 'transaction',
      contractVerified: false,
    })
    expect(result.level).toBe('warning')
  })

  it('should return info for normal sign', () => {
    const result = evaluateSignRisk({
      type: 'message',
      contractVerified: true,
      selectorKnown: true,
      simulationOk: true,
    })
    expect(result.level).toBe('info')
  })
})
