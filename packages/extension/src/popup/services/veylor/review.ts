import { isAddress, zeroAddress } from 'viem'
import { isZcashPaymentAddress } from '@/core/zcash/address'
import type { Direction, Recipient, Review, SwapReview } from './types'

export interface Intent {
  direction: Direction | 'send'
  amount: bigint
  recipient: Recipient | null
  account: string
  home: string
}

export function isPayoutAddress(value: string): boolean {
  return typeof value === 'string' && isAddress(value) && value.toLowerCase() !== zeroAddress
}

export function isClientAmount(amount: bigint) {
  return typeof amount === 'bigint' && amount > 0n && amount < 1n << 64n
}

export function assertShieldedDeposit(address: string, zec: bigint) {
  if (
    !isClientAmount(zec) ||
    !isZcashPaymentAddress(address, 'testnet') ||
    !address.startsWith('utest1')
  )
    throw new Error('invalid-deposit')
}

export function assertLive(review: Review) {
  if (
    typeof review.id !== 'string' ||
    !review.id ||
    !Number.isSafeInteger(review.until) ||
    review.until <= Date.now()
  )
    throw new Error('offer-expired')
}

/** A provider response can quote an output, never change the user's requested input or recipient. */
export function validateReview(intent: Intent, review: Review) {
  assertLive(review)
  const { amount, direction, recipient, account, home } = intent
  if (
    direction !== review.direction ||
    !isClientAmount(amount) ||
    !isClientAmount(review.dollars) ||
    !isPayoutAddress(account) ||
    (recipient &&
      (!isPayoutAddress(recipient.address) || !['sealed', 'plain'].includes(recipient.as)))
  )
    throw new Error('changed')
  if (review.direction === 'send') {
    if (
      !recipient ||
      review.sender !== account ||
      review.dollars !== amount ||
      review.payee.name !== recipient.name ||
      review.payee.as !== recipient.as ||
      review.payee.address.toLowerCase() !== recipient.address.toLowerCase()
    )
      throw new Error('changed')
    return
  }
  if (
    !isClientAmount(review.zec) ||
    typeof review.fee !== 'bigint' ||
    review.fee < 0n ||
    review.fee >= 1n << 64n
  )
    throw new Error('changed')
  if (review.direction === 'buy') {
    if (
      recipient ||
      review.deposit !== null ||
      review.asset !== 'ZEC' ||
      review.recipient !== home ||
      review.dollars !== amount ||
      review.zec <= review.fee
    )
      throw new Error('changed')
    return
  }
  if (
    !review.deposit ||
    review.zec !== amount ||
    review.recipient.toLowerCase() !== (recipient?.address ?? account).toLowerCase() ||
    review.asset !== (recipient?.as === 'plain' ? 'USDC' : 'cUSDC')
  )
    throw new Error('changed')
  assertShieldedDeposit(review.deposit, review.zec)
}

// Escrow confirmation and authorization to send ZEC are two distinct user actions.
export class DepositApproval {
  private waiting?: SwapReview
  private approved?: SwapReview

  begin(review: SwapReview) {
    assertLive(review)
    if (this.waiting || this.approved || review.direction !== 'sell' || !review.deposit)
      throw new Error('changed')
    assertShieldedDeposit(review.deposit, review.zec)
    this.waiting = { ...review }
  }

  private matches(expected: SwapReview | undefined, actual: SwapReview) {
    return (
      expected &&
      expected.id === actual.id &&
      expected.direction === actual.direction &&
      expected.deposit === actual.deposit &&
      expected.zec === actual.zec &&
      expected.fee === actual.fee &&
      expected.dollars === actual.dollars &&
      expected.recipient === actual.recipient &&
      expected.asset === actual.asset &&
      expected.until === actual.until
    )
  }

  accepts(review: SwapReview) {
    return Boolean(this.matches(this.waiting, review) && review.until > Date.now())
  }

  decide(review: SwapReview, accepted: boolean) {
    const allow = accepted && this.accepts(review)
    this.approved = allow ? this.waiting : undefined
    this.waiting = undefined
    return allow
  }

  consume(review: SwapReview) {
    const approved = this.approved
    this.clear()
    if (!this.matches(approved, review)) throw new Error('changed')
    assertLive(review)
  }

  clear() {
    this.waiting = undefined
    this.approved = undefined
  }
}
