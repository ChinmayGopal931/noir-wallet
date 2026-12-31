import { Icon } from '@iconify/react'
import { formatBaseUnitDecimalAmount as decimal } from '@/lib/number-format'
import { newDraft, type previewDraft, type Draft } from '../../services/veylor/form'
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

interface Props {
  preview: ReturnType<typeof previewDraft>
  draft: Draft
  disabled: boolean
  onChange: (draft: Draft) => void
}

export function BridgeForm({ preview, disabled, draft, onChange }: Props) {
  const { mode, target, input, address } = draft
  const sell = mode === 'sell'
  const send = mode === 'send'
  const { available, decimals, unit, limits, estimate, needsRecipient, invalidRecipient } = preview
  return (
    <div className="space-y-3">
      <Tabs
        value={send ? 'send' : 'bridge'}
        onValueChange={tab => onChange(newDraft(tab === 'send' ? 'send' : 'sell'))}
      >
        <PageTabsList aria-label="Veylor actions">
          <PageTabsTrigger disabled={disabled} value="bridge">
            Bridge
          </PageTabsTrigger>
          <PageTabsTrigger disabled={disabled} value="send">
            Send cUSDC
          </PageTabsTrigger>
        </PageTabsList>
      </Tabs>
      <div className="space-y-1">
        <label className="block space-y-2 rounded-xl bg-card px-4 py-3">
          <span className="flex justify-between text-xs text-muted">
            You send <span>{sell ? 'Shielded Zcash' : 'BNB testnet'}</span>
          </span>
          <span className="flex items-center gap-3">
            <AmountInput
              value={input}
              onValueChange={input => onChange({ ...draft, input })}
              decimals={decimals}
              maxLength={24}
              disabled={disabled}
              placeholder="0.00"
              autoComplete="off"
              aria-label={`Amount in ${unit}`}
              className="w-full min-w-0 rounded bg-transparent text-2xl font-medium tabular-nums focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50"
            />
            <span className="font-medium">{unit}</span>
          </span>
          {sell && (
            <span className="block text-xs text-muted">
              Available <AmountDisplay value={available} symbol="ZEC" />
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
                disabled={disabled}
                onClick={() => onChange(newDraft(sell ? 'buy' : 'sell'))}
              >
                <Icon icon="lucide:arrow-down-up" aria-hidden="true" />
              </Button>
            </div>
            <div className="rounded-xl bg-card px-4 py-3">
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
        <fieldset className="space-y-2" disabled={disabled}>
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
    </div>
  )
}
