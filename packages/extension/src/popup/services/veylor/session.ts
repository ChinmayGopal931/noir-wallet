import { DEFAULT_FEE_TIER } from '@/config/fee'
import { selectDepositFee, resolveReviewedPayment } from '@/core/zcash/fee-policy'
import { formatBaseUnitDecimalAmount } from '@/lib/number-format'
import type { useTransaction } from '@/popup/hooks/useTransaction'
import { captureActiveAccountScope } from '@/popup/lib/active-account-scope'
import { zcashWalletRuntimeClient } from '@/popup/services/zcash-wallet-runtime-client'
import { useWalletStore } from '@/store/wallet-store'
import { veylorAddress } from './account'
import { connectVeylor } from './client'
import {
  assertLive,
  assertShieldedDeposit,
  DepositApproval,
  validateReview,
  type Intent
} from './review'
import type { Portfolio, Review, SwapReview } from './types'

export interface PaymentPrompt {
  terms: SwapReview
  decide: (allow: boolean) => void
}

interface SessionOptions {
  accountKey: string
  home: string
  sendTransaction: ReturnType<typeof useTransaction>['sendTransaction']
  onUpdate: (state: Portfolio) => void
  onPayment: (prompt: PaymentPrompt | null) => void
  onFailure: (message: string) => void
}

export function openVeylorSession(options: SessionOptions) {
  const { accountKey, home, onPayment, onFailure } = options
  const approval = new DepositApproval()
  let dismiss: (() => void) | undefined
  let closed = false
  let estimate: { to: string; amount: bigint; fee: ReturnType<typeof selectDepositFee> } | undefined
  let reviewed: Review | undefined

  function check() {
    const state = useWalletStore.getState()
    if (
      closed ||
      captureActiveAccountScope()?.accountKey !== accountKey ||
      veylorAddress(state.currentNetwork, state.getCurrentWallet(), state.getCurrentAccount()) !==
        home
    )
      throw new Error('changed')
  }

  async function estimateFee(to: string, amount: bigint) {
    assertShieldedDeposit(to, amount)
    check()
    const quote = await zcashWalletRuntimeClient.estimateDeposit({
      sourceAddress: home,
      fundingSource: 'shielded',
      amount: formatBaseUnitDecimalAmount(amount, 8),
      to,
      feeTier: DEFAULT_FEE_TIER
    })
    check()
    return quote
  }

  function matchingEstimate(terms: SwapReview) {
    if (
      !estimate ||
      estimate.to !== terms.deposit ||
      estimate.amount !== terms.zec ||
      String(estimate.fee.feeZats) !== String(terms.fee)
    )
      throw new Error('changed')
    return estimate
  }

  function dispose() {
    closed = true
    dismiss?.()
    approval.clear()
    estimate = undefined
    reviewed = undefined
  }

  const client = connectVeylor({
    check,
    update: options.onUpdate,
    disconnected() {
      dispose()
      onFailure('disconnected')
    },
    async estimate(to, amount) {
      const quote = await estimateFee(to, amount)
      const fee = selectDepositFee(
        {
          feeZats: Number(quote.feeZats),
          feeQuote: 'feeQuote' in quote ? quote.feeQuote : null,
          nu8: quote.nu8,
          loading: false,
          error: false
        },
        DEFAULT_FEE_TIER
      )
      if (!fee.ready) throw new Error('fee')
      estimate = { to, amount, fee }
      return BigInt(quote.feeZats)
    },
    async approve(terms) {
      if (dismiss || !approval.accepts(terms)) return false
      return new Promise<boolean>(resolve => {
        const decide = (accepted: boolean) => {
          if (dismiss !== cancel) return
          dismiss = undefined
          if (!closed) onPayment(null)
          resolve(approval.decide(terms, accepted && !closed))
        }
        const cancel = () => decide(false)
        dismiss = cancel
        onPayment({ terms, decide })
      })
    },
    async send(terms) {
      approval.consume(terms)
      const prior = matchingEstimate(terms)
      estimate = undefined
      const latest = await estimateFee(prior.to, prior.amount)
      const payment = resolveReviewedPayment(prior.fee, prior.fee, latest)
      if (!payment) {
        onFailure('fee')
        throw new Error('fee')
      }
      assertLive(terms)
      check()
      try {
        const result = await options.sendTransaction({
          from: home,
          fromType: 'shielded',
          to: prior.to,
          amount: formatBaseUnitDecimalAmount(terms.zec, 8),
          fee: formatBaseUnitDecimalAmount(terms.fee, 8),
          expectedAccountKey: accountKey,
          ...payment
        })
        if (
          result.step === 'sync-required' ||
          result.step === 'failed' ||
          !result.txHash ||
          !/^[0-9a-f]{64}$/i.test(result.txHash)
        )
          throw new Error('broadcast')
        return result.txHash
      } catch {
        if (!closed) onFailure('broadcast')
        throw new Error('broadcast')
      }
    }
  })

  async function review(intent: Omit<Intent, 'home'>) {
    const { direction, amount, recipient } = intent
    if (reviewed || dismiss) throw new Error('changed')
    // An escrow may have expired before it requested a payment.
    approval.clear()
    estimate = undefined
    let result: Review
    if (direction === 'send') {
      if (!recipient) throw new Error('bad-address')
      result = await client.request('reviewSend', amount, recipient)
    } else {
      result = await client.request('review', direction, amount, recipient)
    }
    try {
      check()
      validateReview({ ...intent, home }, result)
      if (result.direction === 'sell') matchingEstimate(result)
      reviewed = result
      return result
    } catch (error) {
      await client.request('discard', result.id)
      throw error
    }
  }

  async function decide(offer: Review, accepted: boolean) {
    if (!reviewed || reviewed !== offer) throw new Error('changed')
    reviewed = undefined
    if (!accepted) {
      estimate = undefined
      return client.request('discard', offer.id)
    }
    try {
      assertLive(offer)
      if (offer.direction === 'sell') approval.begin(offer)
      await client.request('confirm', offer.id)
    } catch (error) {
      approval.clear()
      await client.request('discard', offer.id)
      throw error
    }
  }

  return {
    select: () => client.request('select', accountKey, home),
    unlock: (password: string, create: boolean) => client.request('unlock', password, create),
    rates: () => client.request('rate'),
    refresh: () => client.request('refresh'),
    resolve: (name: string) => client.request('resolve', name),
    review,
    decide,
    close() {
      dispose()
      client.close()
    }
  }
}

export type VeylorSession = ReturnType<typeof openVeylorSession>
