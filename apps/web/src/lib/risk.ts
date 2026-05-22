import type { RiskLevel } from '../types/domain'

export interface RiskDecision {
  level: RiskLevel
  title: string
  description: string
  requireExplicitConfirm: boolean
}

function isUnlimitedAllowance(amount?: string): boolean {
  if (!amount) {
    return false
  }
  const lower = amount.toLowerCase()
  return lower.includes('max') || lower.includes('ffffffff')
}

export function evaluateSignRisk(input: {
  type: 'message' | 'transaction' | 'permit' | 'permit2'
  contractVerified?: boolean
  selectorKnown?: boolean
  simulationOk?: boolean
  amount?: string
}): RiskDecision {
  if (input.type === 'permit2' || input.type === 'permit') {
    if (isUnlimitedAllowance(input.amount)) {
      return {
        level: 'danger',
        title: '检测到高风险授权签名',
        description: '当前签名可能授予无限额度授权，请确认授权地址和金额。',
        requireExplicitConfirm: true,
      }
    }
    return {
      level: 'warning',
      title: '检测到代币授权签名',
      description: '这不是普通登录签名，可能导致代币转移权限被授予第三方。',
      requireExplicitConfirm: true,
    }
  }

  if (input.contractVerified === false) {
    return {
      level: 'warning',
      title: '目标合约未验证',
      description: '建议只与已验证合约交互，降低被恶意合约利用的风险。',
      requireExplicitConfirm: true,
    }
  }

  if (input.selectorKnown === false) {
    return {
      level: 'warning',
      title: '函数选择器无法识别',
      description: '请谨慎确认原始 calldata，未知函数可能包含危险操作。',
      requireExplicitConfirm: true,
    }
  }

  if (input.simulationOk === false) {
    return {
      level: 'danger',
      title: '模拟执行失败',
      description: '交易模拟失败或可能回滚，建议取消本次签名。',
      requireExplicitConfirm: true,
    }
  }

  return {
    level: 'info',
    title: '风险检查通过',
    description: '未发现明显高风险信号，但仍请核对金额、地址和网络。',
    requireExplicitConfirm: false,
  }
}
