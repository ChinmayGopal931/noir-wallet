import type { Portfolio, SwapReview, VeylorOperations } from './types'

interface WalletEvents {
  check(): void
  update(state: Portfolio): void
  estimate(to: string, zec: bigint): Promise<bigint>
  approve(terms: SwapReview): Promise<boolean>
  send(terms: SwapReview): Promise<string>
  disconnected(): void
}

type EventMessage =
  | { call: 'check'; args: [] }
  | { call: 'update'; args: [Portfolio] }
  | { call: 'estimate'; args: [string, bigint] }
  | { call: 'approve' | 'send'; args: [SwapReview] }

type Response = { value: unknown } | { problem: { message: string } }
type Pending = { resolve: (value: unknown) => void; reject: (error: Error) => void }

/** This dedicated worker can request a reviewed ZEC payment. It has no generic signing method. */
export function connectVeylor(events: WalletEvents) {
  const worker = new Worker(chrome.runtime.getURL('veylor/engine.js'), { type: 'module' })
  const pending = new Map<number, Pending>()
  let sequence = 0
  let closed = false

  async function handle(message: EventMessage) {
    events.check()
    switch (message.call) {
      case 'check':
        return
      case 'update':
        return events.update(...message.args)
      case 'estimate':
        return events.estimate(...message.args)
      case 'approve':
        return events.approve(...message.args)
      case 'send':
        return events.send(...message.args)
      default:
        throw new Error('unsupported')
    }
  }

  worker.onmessage = ({ data }: MessageEvent<{ id: number } & (EventMessage | Response)>) => {
    if (closed || !Number.isSafeInteger(data?.id) || data.id <= 0) return
    const { id } = data
    if ('call' in data) {
      void handle(data).then(
        value => {
          if (!closed) worker.postMessage({ id, value })
        },
        () => {
          if (!closed)
            worker.postMessage({ id, problem: { name: 'Error', message: 'wallet-rejected' } })
        }
      )
      return
    }
    const entry = pending.get(id)
    pending.delete(id)
    if ('value' in data) entry?.resolve(data.value)
    else
      entry?.reject(
        new Error(typeof data.problem?.message === 'string' ? data.problem.message : 'disconnected')
      )
  }

  function close() {
    if (closed) return
    closed = true
    worker.terminate()
    for (const entry of pending.values()) entry.reject(new Error('disconnected'))
    pending.clear()
  }

  worker.onerror = worker.onmessageerror = () => {
    if (closed) return
    close()
    events.disconnected()
  }

  function request<K extends keyof VeylorOperations>(
    call: K,
    ...args: Parameters<VeylorOperations[K]>
  ): Promise<ReturnType<VeylorOperations[K]>> {
    return new Promise((resolve, reject) => {
      if (closed) throw new Error('disconnected')
      events.check()
      const id = ++sequence
      worker.postMessage({ id, call, args })
      pending.set(id, {
        resolve: value => resolve(value as ReturnType<VeylorOperations[K]>),
        reject
      })
    })
  }

  return { request, close }
}
