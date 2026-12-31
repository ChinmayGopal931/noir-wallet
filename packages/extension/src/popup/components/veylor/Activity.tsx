import { formatBaseUnitDecimalAmount as decimal } from '@/lib/number-format'
import { receiptStatus, receiptUrl } from '../../services/veylor/activity'
import type { Portfolio } from '../../services/veylor/types'
import { AmountDisplay } from '../common/AmountDisplay'

function ExplorerLink({ id, label }: { id: string | null; label: string }) {
  const url = receiptUrl(id)
  return (
    url && (
      <a className="block text-primary" href={url} target="_blank" rel="noreferrer">
        {label} ↗
      </a>
    )
  )
}

export function Activity({ portfolio }: { portfolio: Portfolio }) {
  const history = [...portfolio.trades, ...portfolio.transfers].sort((a, b) => b.began - a.began)
  if (!history.length) return null
  return (
    <section className="space-y-2 text-sm" aria-label="Bridge activity">
      <h2 className="font-medium">Bridge activity</h2>
      {history.map(item => (
        <details key={item.id} className="space-y-2 rounded-xl bg-card p-3">
          <summary className="cursor-pointer">
            {receiptStatus(item)}
            <span className="float-right text-xs text-muted">
              {new Date(item.began).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
            </span>
          </summary>
          {'state' in item ? (
            <>
              <AmountDisplay
                value={decimal(item.dollars, 6)}
                symbol={item.as === 'plain' ? 'USDC' : 'cUSDC'}
              />
              <code className="block select-text break-all">{item.to}</code>
              <ExplorerLink id={item.transaction} label="BNB transfer" />
            </>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2">
                <AmountDisplay
                  value={
                    item.direction === 'sell' ? decimal(item.zec, 8) : decimal(item.dollars, 6)
                  }
                  symbol={item.direction === 'sell' ? 'ZEC' : 'cUSDC'}
                />
                <span>→</span>
                <AmountDisplay
                  value={
                    item.direction === 'buy'
                      ? decimal(item.zec - item.fee, 8)
                      : decimal(item.dollars, 6)
                  }
                  symbol={item.fallback ? 'cUSDC' : item.asset}
                />
              </div>
              <code className="block select-text break-all">{item.recipient}</code>
              <ExplorerLink id={item.payment} label="Zcash payment" />
              <ExplorerLink id={item.decision} label="BNB settlement" />
              <ExplorerLink id={item.payout} label="BNB payout" />
              <ExplorerLink id={item.returned} label="Zcash return" />
            </>
          )}
        </details>
      ))}
    </section>
  )
}
