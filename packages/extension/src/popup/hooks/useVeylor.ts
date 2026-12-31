import { useEffect, useRef, useState } from 'react'
import { withTimeout } from '@/lib/async-utils'
import {
  openVeylorSession,
  type PaymentPrompt,
  type VeylorSession
} from '../services/veylor/session'
import type { Portfolio, Rates, Review } from '../services/veylor/types'
import { useTransaction } from './useTransaction'

const messages: Record<string, string> = {
  'another-tab': 'Close the other Veylor session for this account and try again.',
  'bad-address': 'Check the BNB testnet address or .bnb name.',
  'no-buyer': 'No quote is available. Check the Veylor testnet connection.',
  'no-seller': 'Swaps back to Zcash are unavailable right now.',
  'not-enough': 'Insufficient balance for the amount and fee.',
  'send-gas': 'This transfer requires test BNB for gas.',
  'no-bnb': 'This swap requires test BNB for gas.',
  'offer-expired': 'The offer expired. Request a new quote.',
  'still-bridging': 'Wait for the current swap to settle.',
  'still-sending': 'Wait for the current transfer to settle.',
  balance: 'Could not read your cUSDC balance. Check the testnet connection and try again.',
  broadcast: 'Payment status unknown. Check wallet activity before trying again.',
  changed: 'The account or offer changed. Review a new quote.',
  disconnected: 'The Veylor client disconnected. Reopen the bridge.',
  fee: 'The Zcash fee changed. Review a new quote.',
  unlock: 'Could not open Veylor. Check the password and try again.'
}

function messageFor(error: unknown) {
  const code = error instanceof Error ? error.message.split(':')[0] : ''
  return Object.prototype.hasOwnProperty.call(messages, code)
    ? messages[code]
    : 'Unable to complete this request. Check wallet sync and the testnet connection.'
}

export function useVeylor(accountKey: string, home: string) {
  const { sendTransaction } = useTransaction()
  const session = useRef<VeylorSession | null>(null)
  const working = useRef(false)
  const [exists, setExists] = useState<boolean>()
  const [portfolio, setPortfolio] = useState<Portfolio>()
  const [rates, setRates] = useState<Rates>()
  const [review, setReview] = useState<Review>()
  const [payment, setPayment] = useState<PaymentPrompt | null>(null)
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')

  useEffect(() => {
    let current: VeylorSession
    try {
      current = openVeylorSession({
        accountKey,
        home,
        sendTransaction,
        onPayment: setPayment,
        onUpdate: setPortfolio,
        onFailure(code) {
          if (session.current !== current) return
          if (code === 'disconnected') {
            session.current = null
            setPayment(null)
            setReview(undefined)
            setPortfolio(undefined)
            setRates(undefined)
            setExists(undefined)
          }
          setError(messages[code])
        }
      })
    } catch {
      setError(messages.disconnected)
      return
    }
    session.current = current
    void withTimeout(current.select(), 90_000).then(
      known => {
        if (session.current === current) setExists(known)
      },
      reason => {
        if (session.current !== current) return
        session.current = null
        current.close()
        setError(messageFor(reason))
      }
    )
    return () => {
      session.current = null
      current.close()
    }
  }, [accountKey, home, sendTransaction])

  async function run(label: string, work: (client: VeylorSession) => Promise<void>) {
    const current = session.current
    if (!current || working.current) return false
    working.current = true
    setBusy(label)
    setError('')
    try {
      await work(current)
      return current === session.current
    } catch (reason) {
      if (current === session.current) setError(previous => previous || messageFor(reason))
      return false
    } finally {
      working.current = false
      setBusy('')
    }
  }

  function decide(accept: boolean) {
    if (payment) {
      payment.decide(accept)
      return
    }
    if (!review) return
    void run(accept ? 'Confirming…' : 'Cancelling…', async client => {
      try {
        await client.decide(review, accept)
      } finally {
        setReview(undefined)
      }
    })
  }

  return {
    exists,
    portfolio,
    rates,
    review: payment?.terms ?? review,
    confirmingPayment: !!payment,
    decide,
    busy: payment ? '' : busy,
    error,
    unlock: (password: string) =>
      run('Opening…', async client => {
        if (exists === undefined) return
        try {
          await client.unlock(password, !exists)
        } catch {
          throw new Error('unlock')
        }
        setRates(await client.rates())
      }),
    refresh: () =>
      run('Updating…', async client => {
        setRates(undefined)
        setRates(await client.rates())
      }),
    reveal: () =>
      run('Decrypting…', async client => {
        try {
          await client.refresh()
        } catch {
          throw new Error('balance')
        }
      }),
    prepare: (work: (client: VeylorSession) => Promise<Review>) =>
      run('Preparing…', async client => setReview(await work(client)))
  }
}
