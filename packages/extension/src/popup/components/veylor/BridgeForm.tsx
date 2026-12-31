import { Icon } from '@iconify/react'
import { getFundingBalance } from '@/core/wallet/funding-balance'
import { formatBaseUnitDecimalAmount as decimal } from '@/lib/number-format'
import { useActiveZcashBalance } from '../../hooks/usePortfolioSnapshot'
import type { useVeylor } from '../../hooks/useVeylor'
import { newDraft, previewDraft, type Draft } from '../../services/veylor/form'
import type { Portfolio } from '../../services/veylor/types'
import { AmountDisplay } from '../common/AmountDisplay'
import { PageTabsList, PageTabsTrigger } from '../common/PageTabs'
import { AmountInput } from '../ui/amount-input'
import { Button } from '../ui/button'
import { Input } from '../ui/input'
import { Tabs } from '../ui/tabs'
import { WarningBox } from '../ui/WarningBox'

const choices = [
  ['self', 'My balance'],
  ['sealed', 'Private cUSDC'],
  ['plain', 'Public USDC']
] as const

type Props = Pick<ReturnType<typeof useVeylor>, 'rates' | 'busy' | 'prepare'> & {
  portfolio: Portfolio
  draft: Draft
  onChange: (draft: Draft) => void
}

export function BridgeForm({ rates, busy, portfolio, prepare, draft, onChange }: Props) {
  const balance = useActiveZcashBalance()
  const available = getFundingBalance(balance, 'shielded')
  const { mode, target, input, address } = draft
  const sell = mode === 'sell'
  const send = mode === 'send'
  const {
    decimals,
    unit,
    limits,
    estimate,
    valid,
    needsRecipient,
    invalidRecipient,
    error,
    review
  } = previewDraft(draft, rates, portfolio, available)
  return (
    <div className="space-y-3">
      <Tabs
        value={send ? 'send' : 'bridge'}
        onValueChange={tab => onChange(newDraft(tab === 'send' ? 'send' : 'sell'))}
      >
        <PageTabsList aria-label="Veylor actions">
          <PageTabsTrigger disabled={!!busy} value="bridge">
            Bridge
          </PageTabsTrigger>
          <PageTabsTrigger disabled={!!busy} value="send">
            Send cUSDC
          </PageTabsTrigger>
        </PageTabsList>
      </Tabs>
      <div className="space-y-1">
        <label className="block space-y-2 rounded-xl bg-card p-4">
          <span className="flex justify-between text-xs text-muted">
            You send <span>{sell ? 'Shielded Zcash' : 'BNB testnet'}</span>
          </span>
          <span className="flex items-center gap-3">
            <AmountInput
              value={input}
              onValueChange={input => onChange({ ...draft, input })}
              decimals={decimals}
              maxLength={24}
              disabled={!!busy}
              placeholder="0.00"
              autoComplete="off"
              aria-label={`Amount in ${unit}`}
              className="w-full min-w-0 rounded bg-transparent text-2xl font-medium tabular-nums focus-visible:outline-primary"
            />
            <span className="font-medium">{unit}</span>
          </span>
          {sell && (
            <span className="block text-xs text-muted">
              Available <AmountDisplay value={available.available} symbol="ZEC" />
            </span>
          )}
          {!send && (
            <span className="block text-xs text-muted">
              {limits
                ? `${decimal(limits.least, decimals)} – ${decimal(limits.most, decimals)} ${unit}`
                : 'No quote available'}
            </span>
          )}
        </label>
        {!send && (
          <>
            <div className="relative h-0">
              <Button
                size="icon-sm"
                variant="secondary"
                className="absolute left-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-background"
                aria-label="Reverse bridge direction"
                disabled={!!busy}
                onClick={() => onChange(newDraft(sell ? 'buy' : 'sell'))}
              >
                <Icon icon="lucide:arrow-down-up" aria-hidden="true" />
              </Button>
            </div>
            <div className="rounded-xl bg-card p-4">
              <div className="flex justify-between text-xs text-muted">
                Estimated receipt <span>{sell ? 'BNB testnet' : 'Shielded Zcash'}</span>
              </div>
              <div className="mt-2 flex items-center justify-between gap-2">
                <AmountDisplay value={estimate} className="text-2xl font-medium" />
                <span>{sell ? (target === 'plain' ? 'USDC' : 'cUSDC') : 'ZEC'}</span>
              </div>
            </div>
          </>
        )}
      </div>
      {mode !== 'buy' && (
        <fieldset className="space-y-2" disabled={!!busy}>
          <legend className="text-xs text-muted">Deliver to</legend>
          <div className="flex flex-wrap gap-1">
            {choices.map(([value, label]) =>
              send && value === 'self' ? null : (
                <label
                  key={value}
                  className="flex flex-auto cursor-pointer items-center justify-center gap-1 rounded-lg border border-border p-2 text-xs has-checked:border-primary has-checked:bg-primary/10"
                >
                  <input
                    type="radio"
                    name="payout"
                    className="size-3 accent-primary"
                    checked={target === value}
                    onChange={() => onChange({ ...draft, target: value })}
                  />
                  {label}
                </label>
              )
            )}
          </div>
          {needsRecipient && (
            <Input
              aria-label="BNB testnet recipient"
              placeholder="BNB address or .bnb name"
              value={address}
              maxLength={128}
              autoComplete="off"
              spellCheck={false}
              autoCapitalize="none"
              aria-invalid={invalidRecipient}
              onChange={event => onChange({ ...draft, address: event.target.value })}
            />
          )}
          {target === 'plain' && (
            <WarningBox>The recipient and USDC amount will be public.</WarningBox>
          )}
          {target === 'sealed' && (
            <p className="text-xs text-muted">Use a BNB testnet wallet that supports cUSDC.</p>
          )}
        </fieldset>
      )}
      {error && (
        <p role="alert" className="text-sm text-danger">
          {error}
        </p>
      )}
      <Button
        size="wallet"
        className="w-full"
        isLoading={!!busy}
        disabled={!valid}
        onClick={() => void prepare(review)}
      >
        {busy || (send ? 'Review transfer' : 'Review bridge')}
      </Button>
    </div>
  )
}
