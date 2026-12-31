import { useState, type FormEvent } from 'react'
import { buildAccountKey } from '@/core/wallet/account-scope'
import { getFundingBalance } from '@/core/wallet/funding-balance'
import { useWalletStore } from '@/store/wallet-store'
import { PageHeader } from '../components/common/PageHeader'
import { InlineError } from '../components/common/InlineError'
import { Button } from '../components/ui/button'
import { Input } from '../components/ui/input'
import { Activity } from '../components/veylor/Activity'
import { Balance } from '../components/veylor/Balance'
import { BridgeForm } from '../components/veylor/BridgeForm'
import { VeylorReview } from '../components/veylor/Review'
import { useActiveZcashBalance } from '../hooks/usePortfolioSnapshot'
import { useVeylor } from '../hooks/useVeylor'
import { veylorAddress } from '../services/veylor/account'
import { hasActiveOperation } from '../services/veylor/activity'
import { newDraft, previewDraft } from '../services/veylor/form'

function Unlock({
  exists,
  busy,
  unlock
}: {
  exists: boolean
  busy: string
  unlock: ReturnType<typeof useVeylor>['unlock']
}) {
  const [mismatch, setMismatch] = useState(false)

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const data = new FormData(event.currentTarget)
    const password = data.get('password')
    if (typeof password !== 'string') return
    if (!exists && password !== data.get('confirmation')) {
      setMismatch(true)
      return
    }
    setMismatch(false)
    event.currentTarget.reset()
    void unlock(password)
  }

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="space-y-2">
        <h2 className="text-lg font-medium">Veylor testnet</h2>
        <p className="text-sm text-muted">
          {exists
            ? 'Unlock this device’s cUSDC account to view balances or resume a swap.'
            : 'Create a separate password for your Veylor test account. Keep this browser profile. Your Noir recovery phrase cannot restore the cUSDC account.'}
        </p>
      </div>
      <label className="block space-y-2 text-sm">
        <span>{exists ? 'Bridge password' : 'New bridge password'}</span>
        <Input
          type="password"
          name="password"
          required
          minLength={12}
          maxLength={256}
          autoComplete="off"
          placeholder="At least 12 characters"
          disabled={!!busy}
        />
      </label>
      {!exists && (
        <label className="block space-y-2 text-sm">
          <span>Confirm password</span>
          <Input
            type="password"
            name="confirmation"
            required
            minLength={12}
            maxLength={256}
            autoComplete="off"
            disabled={!!busy}
          />
        </label>
      )}
      {mismatch && <InlineError message="The passwords do not match." />}
      <Button type="submit" size="wallet" className="w-full" isLoading={!!busy}>
        {busy || (exists ? 'Unlock Veylor' : 'Create test account')}
      </Button>
    </form>
  )
}

function Session({
  accountKey,
  home,
  lock
}: {
  accountKey: string
  home: string
  lock: () => void
}) {
  const bridge = useVeylor(accountKey, home)
  const [draft, setDraft] = useState(() => newDraft())
  const { portfolio, exists, busy, error, review } = bridge
  const active = portfolio && hasActiveOperation(portfolio)
  const balance = useActiveZcashBalance()
  const preview =
    portfolio && !active && !review
      ? previewDraft(draft, bridge.rates, portfolio, getFundingBalance(balance, 'shielded'))
      : null
  return (
    <div className="page-container">
      <PageHeader
        title={review ? 'Review' : 'Shielded bridge'}
        showBack
        backDisabled={!!busy || !!review}
        rightContent={
          portfolio && !review ? (
            <Button size="sm" variant="ghost" onClick={lock}>
              Lock
            </Button>
          ) : null
        }
      />
      {review ? (
        <VeylorReview
          key={review.id}
          review={review}
          busy={busy}
          payment={bridge.confirmingPayment}
          decide={accept => {
            if (accept) setDraft(newDraft())
            bridge.decide(accept)
          }}
        />
      ) : (
        <div className="page-content space-y-3">
          {error && !preview && (
            <InlineError message={error} onRetry={exists === undefined ? lock : undefined} />
          )}
          {portfolio ? (
            <>
              <div className="flex items-center justify-between text-xs">
                <span className="text-primary">Veylor · Testnet</span>
                <Button
                  size="xs"
                  variant="ghost"
                  disabled={!!busy || active}
                  onClick={bridge.refresh}
                >
                  Refresh quote
                </Button>
              </div>
              <Balance state={portfolio} disabled={!!busy || !!active} reveal={bridge.reveal} />
              {preview ? (
                <BridgeForm draft={draft} onChange={setDraft} preview={preview} disabled={!!busy} />
              ) : (
                <p className="text-sm text-muted">
                  Keep this view open while Veylor settles your transaction.
                </p>
              )}
              <Activity portfolio={portfolio} />
              <p className="text-xs text-muted">
                ZEC stays shielded. BNB addresses, gas and timing are public. Veylor receives the
                quote details.
              </p>
            </>
          ) : exists !== undefined ? (
            <Unlock exists={exists} busy={busy} unlock={bridge.unlock} />
          ) : (
            !error && <p role="status">Connecting to Veylor…</p>
          )}
        </div>
      )}
      {preview && (
        <footer className="page-footer space-y-2">
          {(error || preview.error) && <InlineError message={error || preview.error} />}
          <Button
            size="wallet"
            className="w-full"
            isLoading={!!busy}
            disabled={!preview.valid}
            onClick={() => void bridge.prepare(preview.review)}
          >
            {busy || (draft.mode === 'send' ? 'Review transfer' : 'Review bridge')}
          </Button>
        </footer>
      )}
    </div>
  )
}

export default function VeylorBridge() {
  const network = useWalletStore(state => state.currentNetwork)
  const wallet = useWalletStore(state => state.getCurrentWallet())
  const account = useWalletStore(state => state.getCurrentAccount())
  const [generation, setGeneration] = useState(0)
  const home = veylorAddress(network, wallet, account)
  if (!wallet || !account || !home) {
    return (
      <div className="page-container">
        <PageHeader title="Shielded bridge" showBack />
        <p className="page-content">Choose a software account with shielded ZEC on testnet.</p>
      </div>
    )
  }

  const accountKey = buildAccountKey(network, wallet.id, account.id)
  return (
    <Session
      key={JSON.stringify([accountKey, home, generation])}
      accountKey={accountKey}
      home={home}
      lock={() => setGeneration(value => value + 1)}
    />
  )
}
