/** Wallet-facing interface of the separately supplied Veylor testnet client.
 * Amounts cross the worker boundary in zatoshis or millionths of a dollar.
 */
export type Payout = 'sealed' | 'plain'
export type Direction = 'sell' | 'buy'
export type Recipient = { address: string; name: string | null; as: Payout }
type Rate = { price: bigint; least: bigint; most: bigint }
export type Rates = Rate & { sells: Rate | null }

export interface SwapReview {
  id: string
  direction: Direction
  zec: bigint
  dollars: bigint
  fee: bigint
  recipient: string
  asset: 'ZEC' | 'cUSDC' | 'USDC'
  deposit: string | null
  until: number
}

export interface TransferReview {
  id: string
  direction: 'send'
  dollars: bigint
  sender: string
  payee: Recipient
  until: number
}
export type Review = SwapReview | TransferReview

export interface SwapReceipt extends Omit<SwapReview, 'until' | 'deposit'> {
  began: number
  status: string
  fallback?: boolean
  payment: string | null
  decision: string | null
  payout: string | null
  returned: string | null
}

export interface TransferReceipt {
  id: string
  began: number
  to: string
  dollars: bigint
  as: Payout
  state: 'sealing' | 'sending' | 'checking' | 'paying' | 'sent' | 'failed'
  transaction: string | null
}

export interface Portfolio {
  address: string
  balance: bigint | null
  plain: bigint | null
  seenAt: number | null
  reading: boolean
  trades: SwapReceipt[]
  transfers: TransferReceipt[]
  unread: boolean
}

export interface VeylorOperations {
  select(scope: string, address: string): boolean
  unlock(password: string, creating: boolean): void
  refresh(): void
  rate(): Rates
  resolve(name: string): string | null
  review(direction: Direction, amount: bigint, recipient: Recipient | null): SwapReview
  reviewSend(amount: bigint, recipient: Recipient): TransferReview
  discard(id: string): void
  confirm(id: string): void
}
