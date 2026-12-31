import { useEffect, useState } from 'react'
import { formatBaseUnitDecimalAmount as decimal } from '@/lib/number-format'
import type { Portfolio } from '../../services/veylor/types'
import { AmountDisplay } from '../common/AmountDisplay'
import { DetailRow } from '../common/DetailRow'
import { Button } from '../ui/button'

export function Balance({
  state,
  disabled,
  reveal
}: {
  state: Portfolio
  disabled: boolean
  reveal: () => Promise<void>
}) {
  const [visible, setVisible] = useState(false)
  useEffect(() => {
    if (!visible) return
    const hide = () => setVisible(false)
    const timer = setTimeout(hide, 30_000)
    window.addEventListener('blur', hide)
    document.addEventListener('visibilitychange', hide)
    return () => {
      clearTimeout(timer)
      window.removeEventListener('blur', hide)
      document.removeEventListener('visibilitychange', hide)
    }
  }, [visible])

  return (
    <div className="space-y-1 rounded-xl bg-card px-4 py-2 text-sm">
      <DetailRow label="Encrypted cUSDC">
        {visible && state.balance !== null && !state.reading && (
          <AmountDisplay value={decimal(state.balance, 6)} />
        )}
        <Button
          size="xs"
          variant="link"
          disabled={!visible && (disabled || state.reading)}
          onClick={() => {
            setVisible(!visible)
            if (!visible) void reveal()
          }}
        >
          {visible ? 'Hide' : state.reading ? 'Decrypting…' : 'Reveal'}
        </Button>
      </DetailRow>
      {state.plain !== null && state.plain > 0n && (
        <DetailRow label="Public USDC">
          <AmountDisplay value={decimal(state.plain, 6)} />
        </DetailRow>
      )}
      <details className="text-xs">
        <summary className="cursor-pointer text-muted">BNB testnet address</summary>
        <code className="mt-2 block select-text break-all">{state.address}</code>
      </details>
    </div>
  )
}
