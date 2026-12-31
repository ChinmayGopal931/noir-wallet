import { ZCASH_TESTNET_EXPLORERS } from '@/config/block-explorers'
import { findBuiltinEvmNetworkConfig } from '@/config/networks'
import { formatBlockExplorerLink } from '@/lib/block-explorer-preferences'
import type { Portfolio, SwapReceipt, TransferReceipt } from './types'

type Receipt = SwapReceipt | TransferReceipt

const swapLabels: Record<string, string> = {
  sealing: 'Encrypting with Zama',
  opening: 'Locking cUSDC',
  checking: 'Verifying escrow',
  paying: 'Waiting for Noir',
  waiting: 'Waiting for Zcash confirmations',
  overdue: 'Requesting settlement',
  passing: 'Delivering USDC',
  refused: 'Recovering funds',
  returning: 'Returning shielded ZEC',
  returned: 'ZEC returned',
  dropped: 'Swap stopped',
  agreeing: 'Releasing cUSDC',
  agreed: 'Claiming ZEC',
  taking: 'Receiving shielded ZEC',
  bought: 'Shielded ZEC received',
  refunding: 'Returning cUSDC',
  refunded: 'cUSDC returned',
  refusing: 'Requesting refund'
}

export function receiptStatus(item: Receipt) {
  if ('state' in item) {
    return {
      sealing: 'Encrypting with Zama',
      sending: 'Sending cUSDC',
      checking: 'Checking transfer',
      paying: 'Delivering USDC',
      sent: item.as === 'plain' ? 'USDC sent' : 'cUSDC sent',
      failed: 'Transfer failed'
    }[item.state]
  }
  if (item.direction === 'sell' && item.status === 'waiting' && !item.payment)
    return 'Checking for a ZEC payment'
  if (item.status === 'paid')
    return item.fallback ? 'Payout returned as cUSDC' : item.asset + ' delivered'
  if (item.fallback && item.status === 'passing') return 'Returning cUSDC'
  return swapLabels[item.status] ?? 'Checking settlement'
}

export function hasActiveOperation({ trades, transfers }: Portfolio) {
  return (
    trades.some(
      item => !['bought', 'returned', 'refunded', 'dropped', 'paid'].includes(item.status)
    ) || transfers.some(item => item.state !== 'sent' && item.state !== 'failed')
  )
}

export function receiptUrl(id: string | null) {
  if (!id) return null
  if (/^0x[a-f0-9]{64}$/i.test(id)) {
    const chain = findBuiltinEvmNetworkConfig('testnet', 'eip155:97')
    return chain ? formatBlockExplorerLink(chain.explorerUrl, 'tx', id) : null
  }
  if (!/^[a-f0-9]{64}$/i.test(id)) return null
  const { baseUrl, transactionPath } = ZCASH_TESTNET_EXPLORERS.standard
  return formatBlockExplorerLink(baseUrl, transactionPath, id)
}
