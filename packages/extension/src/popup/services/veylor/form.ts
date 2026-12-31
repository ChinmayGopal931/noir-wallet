import { getFundingAmountError, type FundingBalance } from '@/core/wallet/funding-balance'
import { formatBaseUnitDecimalAmount, parsePositiveDisplayUnitAmount } from '@/lib/number-format'
import { isClientAmount, isPayoutAddress } from './review'
import type { VeylorSession } from './session'
import type { Direction, Payout, Portfolio, Rates, Recipient } from './types'

export type Mode = Direction | 'send'
export interface Draft {
  mode: Mode
  target: 'self' | Payout
  address: string
  input: string
}

export function newDraft(mode: Mode = 'sell'): Draft {
  return { mode, target: mode === 'send' ? 'sealed' : 'self', input: '', address: '' }
}

function payoutFor({ mode, target, address }: Draft) {
  if (mode === 'buy' || target === 'self') return null
  const raw = address.trim()
  const name = raw.toLowerCase().endsWith('.bnb') ? raw.toLowerCase() : null
  const valid = name ? name.length > 4 && !/\s/.test(name) : isPayoutAddress(raw)
  return { raw, name, valid, as: target }
}

export function previewDraft(
  draft: Draft,
  rates: Rates | undefined,
  portfolio: Portfolio,
  available: FundingBalance
) {
  const { mode, input } = draft
  const sell = mode === 'sell'
  const send = mode === 'send'
  const decimals = sell ? 8 : 6
  const limits = sell ? rates : rates?.sells
  const amount = BigInt(parsePositiveDisplayUnitAmount(input, decimals) ?? '0')
  const unit = sell ? 'ZEC' : 'cUSDC'
  const payout = payoutFor(draft)
  const fundingError = sell ? getFundingAmountError(input, available) : null
  const insufficient = sell
    ? !!fundingError
    : portfolio.balance !== null && amount > portfolio.balance
  const invalidRecipient = !!payout?.raw && !payout.valid
  const inRange =
    send || (limits && limits.price > 0n && amount >= limits.least && amount <= limits.most)
  const valid =
    !!inRange &&
    isClientAmount(amount) &&
    !insufficient &&
    (!payout || payout.valid) &&
    !portfolio.unread

  const estimate =
    send || !limits?.price || !isClientAmount(amount)
      ? null
      : sell
        ? formatBaseUnitDecimalAmount((amount * limits.price) / 100_000_000n, 6)
        : formatBaseUnitDecimalAmount((amount * 100_000_000n) / limits.price, 8)

  let error = ''
  if (portfolio.unread) error = 'Update Veylor to read previous transactions before continuing.'
  else if (invalidRecipient) error = 'Check the BNB testnet address or .bnb name.'
  else if (input && !isClientAmount(amount))
    error = `Enter a positive amount with up to ${decimals} decimals.`
  else if (fundingError === 'pending') error = 'Wait for your shielded ZEC to confirm.'
  else if (insufficient) error = `Insufficient ${unit} balance.`
  else if (amount && limits && !inRange) error = 'Enter an amount in the quoted range.'

  async function review(client: VeylorSession) {
    if (!valid) throw new Error('changed')
    let recipient: Recipient | null = null
    if (payout) {
      const { name, raw, as } = payout
      const address = name ? await client.resolve(name) : raw
      if (!address || !isPayoutAddress(address)) throw new Error('bad-address')
      recipient = { address, name, as }
    }
    return client.review({ direction: mode, amount, recipient, account: portfolio.address })
  }

  return {
    available: available.available,
    decimals,
    unit,
    limits,
    estimate,
    valid,
    error,
    needsRecipient: !!payout,
    invalidRecipient,
    review
  }
}
