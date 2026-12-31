import { useEffect, useState } from 'react'
import { formatBaseUnitDecimalAmount as decimal, formatReviewAmount } from '@/lib/number-format'
import type { Review } from '../../services/veylor/types'
import { DetailRow } from '../common/DetailRow'
import { Button } from '../ui/button'
import { WarningBox } from '../ui/WarningBox'

interface Props {
  review: Review
  payment: boolean
  busy: string
  decide: (accept: boolean) => void
}

// A confirmation must show every digit, even when the portfolio would round the amount.
function ExactAmount({ value, symbol }: { value: string; symbol: string }) {
  return (
    <span className="break-all tabular-nums">
      {formatReviewAmount(value).full} {symbol}
    </span>
  )
}

export function VeylorReview({ review, payment, busy, decide }: Props) {
  const remaining = () => Math.max(0, Math.ceil((review.until - Date.now()) / 1000))
  const [seconds, setSeconds] = useState(remaining)
  useEffect(() => {
    const timer = setInterval(() => setSeconds(remaining()), 1000)
    return () => clearInterval(timer)
  }, [review.until])

  const direct = review.direction === 'send'
  const sell = review.direction === 'sell'
  const asset = direct ? (review.payee.as === 'plain' ? 'USDC' : 'cUSDC') : review.asset
  const action = direct
    ? asset === 'USDC'
      ? 'Send public USDC'
      : 'Send private cUSDC'
    : payment
      ? 'Confirm shielded payment'
      : sell
        ? 'Request escrow'
        : 'Lock cUSDC'
  const dollars = decimal(review.dollars, 6)

  return (
    <>
      <div className="page-content space-y-4">
        <DetailRow
          label={payment ? 'Escrow verified' : direct ? 'Review transfer' : 'Review offer'}
        >
          <span className="text-xs text-muted">{seconds ? `${seconds}s left` : 'Expired'}</span>
        </DetailRow>
        <div className="space-y-3 rounded-xl bg-card p-4">
          <DetailRow label="You send">
            <ExactAmount
              value={sell ? decimal(review.zec, 8) : dollars}
              symbol={sell ? 'ZEC' : 'cUSDC'}
            />
          </DetailRow>
          <DetailRow label="Recipient gets">
            <ExactAmount
              value={asset === 'ZEC' && !direct ? decimal(review.zec - review.fee, 8) : dollars}
              symbol={asset}
            />
          </DetailRow>
          {!direct && (
            <DetailRow label="Zcash fee">
              <ExactAmount value={decimal(review.fee, 8)} symbol="ZEC" />
            </DetailRow>
          )}
          {sell && (
            <DetailRow label="Total debit">
              <ExactAmount value={decimal(review.zec + review.fee, 8)} symbol="ZEC" />
            </DetailRow>
          )}
        </div>
        <div className="space-y-1 text-sm">
          <div className="text-muted">
            {asset === 'ZEC' ? 'Shielded Zcash recipient' : 'BNB testnet recipient'}
          </div>
          {direct && review.payee.name && <span>{review.payee.name}</span>}
          <code className="block select-text break-all">
            {direct ? review.payee.address : review.recipient}
          </code>
        </div>
        {sell && (
          <details className="text-sm">
            <summary className="cursor-pointer text-muted">Shielded escrow address</summary>
            <code className="mt-1 block select-text break-all">{review.deposit}</code>
          </details>
        )}
        {asset === 'USDC' && (
          <WarningBox>Public USDC exposes the amount and recipient on BNB Chain.</WarningBox>
        )}
        <p className="text-sm text-muted">
          {direct
            ? 'This transfer uses test BNB for gas.'
            : payment
              ? 'Veylor verified the lock. Confirm the ZEC amount and fee before signing.'
              : sell
                ? 'Veylor locks cUSDC first. You will confirm the shielded payment separately.'
                : 'Veylor locks cUSDC until the shielded ZEC payment is confirmed. Test BNB fees may apply.'}
        </p>
      </div>
      <footer className="page-footer flex flex-col gap-1">
        <Button size="wallet" isLoading={!!busy} disabled={!seconds} onClick={() => decide(true)}>
          {busy || action}
        </Button>
        <Button variant="ghost" disabled={!!busy} onClick={() => decide(false)}>
          Cancel
        </Button>
      </footer>
    </>
  )
}
