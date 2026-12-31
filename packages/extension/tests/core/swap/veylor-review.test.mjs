import assert from 'node:assert/strict'
import { test } from 'node:test'
import { bech32m } from '@scure/base'
import { veylorAddress } from '../../../src/popup/services/veylor/account.ts'
import { newDraft, previewDraft } from '../../../src/popup/services/veylor/form.ts'
import { DepositApproval, validateReview } from '../../../src/popup/services/veylor/review.ts'

const testAddress = seed =>
  bech32m.encode('utest', bech32m.toWords(new Uint8Array(64).fill(seed)), false)
const home = testAddress(1)
const account = '0x' + '1'.repeat(40)
const recipient = { name: null, address: '0x' + '2'.repeat(40), as: 'sealed' }
const sale = {
  id: 'sale',
  direction: 'sell',
  recipient: account,
  deposit: testAddress(2),
  asset: 'cUSDC',
  zec: 150000n,
  fee: 1500n,
  dollars: 1570000n,
  until: Date.now() + 600000
}

test('Veylor only accepts a software account with Zcash enabled on testnet', () => {
  const wallet = { keySource: 'software' }
  const data = { addresses: { shielded: home } }
  assert.equal(veylorAddress('testnet', wallet, data), home)
  assert.equal(veylorAddress('mainnet', wallet, data), null)
  assert.equal(veylorAddress('testnet', { keySource: 'ledger' }, data), null)
  assert.equal(veylorAddress('testnet', { privateKeyScope: { chainFamily: 'eip155' } }, data), null)
  assert.equal(
    veylorAddress('testnet', wallet, { ...data, networkSelections: { testnet: ['evm'] } }),
    null
  )
  assert.equal(veylorAddress('testnet', wallet, { addresses: { shielded: 'u1abc' } }), null)
  assert.equal(veylorAddress('testnet', wallet, { addresses: { shielded: 'utest1abc' } }), null)
})

test('The wallet preserves base units, confirmed funds and the selected payout when requesting a review', async () => {
  const funds = { available: '0.00150001', pending: '2' }
  const portfolio = { address: account, balance: 1500001n, unread: false }
  const rates = {
    price: 1000000000n,
    least: 100000n,
    most: 300000n,
    sells: { price: 1000000000n, least: 1000000n, most: 3000000n }
  }
  const draft = { ...newDraft(), input: '0.00150001' }
  const preview = change => previewDraft({ ...draft, ...change }, rates, portfolio, funds)
  const client = { review: intent => intent, resolve: async () => recipient.address }
  assert.deepEqual(await preview({}).review(client), {
    direction: 'sell',
    amount: 150001n,
    recipient: null,
    account
  })
  assert.deepEqual(await preview({ mode: 'buy', input: '1.500001' }).review(client), {
    direction: 'buy',
    amount: 1500001n,
    recipient: null,
    account
  })
  const publicSale = preview({ target: 'plain', address: 'merchant.bnb' })
  assert.deepEqual((await publicSale.review(client)).recipient, {
    ...recipient,
    as: 'plain',
    name: 'merchant.bnb'
  })
  await assert.rejects(publicSale.review({ ...client, resolve: async () => null }), /bad-address/)
  const transfer = { ...newDraft('send'), input: '1.500001', address: recipient.address }
  const send = previewDraft(transfer, undefined, portfolio, funds)
  assert.deepEqual(await send.review(client), {
    direction: 'send',
    amount: 1500001n,
    recipient,
    account
  })
  for (const change of [
    { input: '0.00150002' },
    { input: '0.00099' },
    { input: '0.001500001' },
    { mode: 'buy', input: '1.500002' },
    { ...transfer, input: '1.5000001' },
    { ...transfer, address: '' }
  ])
    await assert.rejects(preview(change).review(client), /changed/)
})

test('Veylor binds both swap directions and direct transfers to the requested destination, token and input', () => {
  const intent = { home, account, direction: 'sell', amount: sale.zec, recipient: null }
  validateReview(intent, sale)
  for (const change of [
    { zec: 1n },
    { dollars: 0n },
    { dollars: 1n << 64n },
    { recipient: recipient.address },
    { asset: 'USDC' },
    { deposit: 't1' + 'a'.repeat(33) },
    { deposit: 'u1' + 'q'.repeat(74) },
    { deposit: 'utest1' + 'q'.repeat(74) },
    { until: 0 },
    { until: NaN },
    { fee: -1n }
  ])
    assert.throws(() => validateReview(intent, { ...sale, ...change }))
  const direct = { ...intent, recipient: { ...recipient, as: 'plain' } }
  const publicPayout = { ...sale, recipient: recipient.address, asset: 'USDC' }
  validateReview(direct, publicPayout)
  assert.throws(() => validateReview(direct, { ...publicPayout, asset: 'cUSDC' }))
  const back = { ...intent, direction: 'buy', amount: sale.dollars }
  const purchase = { ...sale, direction: 'buy', recipient: home, asset: 'ZEC', deposit: null }
  validateReview(back, purchase)
  for (const change of [
    { recipient: sale.deposit },
    { fee: sale.zec },
    { dollars: 1n },
    { deposit: home }
  ])
    assert.throws(() => validateReview(back, { ...purchase, ...change }))
  const send = { ...back, direction: 'send', recipient }
  const transfer = {
    id: 'transfer',
    direction: 'send',
    sender: account,
    dollars: sale.dollars,
    payee: recipient,
    until: sale.until
  }
  validateReview(send, transfer)
  const zero = { ...recipient, address: '0x' + '0'.repeat(40) }
  assert.throws(() => validateReview({ ...send, recipient: zero }, { ...transfer, payee: zero }))
  for (const change of [
    { sender: recipient.address },
    { dollars: 1n },
    { payee: { ...recipient, as: 'plain' } },
    { payee: { ...recipient, address: account } }
  ])
    assert.throws(() => validateReview(send, { ...transfer, ...change }))
})

test('A Veylor escrow request cannot authorize a payment or reuse a prior decision', () => {
  const guard = new DepositApproval()
  guard.begin(sale)
  assert.throws(() => guard.consume(sale))
  guard.begin(sale)
  assert.equal(guard.decide(sale, false), false)
  assert.throws(() => guard.consume(sale))
  for (const change of [
    { id: 'new' },
    { fee: 1n },
    { asset: 'USDC' },
    { zec: 1n },
    { dollars: 1n },
    { deposit: home },
    { recipient: recipient.address },
    { until: sale.until + 1 },
    { direction: 'buy' }
  ]) {
    guard.begin(sale)
    assert.equal(guard.accepts({ ...sale, ...change }), false)
    assert.equal(guard.decide(sale, true), true)
    assert.throws(() => guard.consume({ ...sale, ...change }))
    assert.throws(() => guard.consume(sale))
  }
  guard.begin(sale)
  assert.equal(guard.decide(sale, true), true)
  guard.consume({ ...sale })
  assert.throws(() => guard.consume(sale))
})

test('The deposit expires even if the user already approved it', t => {
  t.mock.timers.enable({ apis: ['Date'], now: 1000 })
  const guard = new DepositApproval()
  const review = { ...sale, until: 1100 }
  guard.begin(review)
  assert.equal(guard.decide(review, true), true)
  t.mock.timers.tick(101)
  assert.throws(() => guard.consume(review), /offer-expired/)
  assert.throws(() => guard.begin(review), /offer-expired/)
})
