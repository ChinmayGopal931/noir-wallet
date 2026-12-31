import { isAccountNetworkEnabled } from '@/core/wallet/account-network-selection'
import { isZcashPaymentAddress } from '@/core/zcash/address'
import type { AccountData, Network, WalletItem } from '@/types/wallet'

/** Home and the route must agree on which accounts can sign a shielded testnet payment. */
export function veylorAddress(
  network: Network,
  wallet?: WalletItem | null,
  account?: AccountData | null
) {
  if (
    network !== 'testnet' ||
    !wallet ||
    !account ||
    (wallet.keySource ?? 'software') !== 'software' ||
    wallet.privateKeyScope ||
    !isAccountNetworkEnabled(account, network, 'zcash')
  )
    return null

  const { shielded } = account.networkAddresses?.testnet ?? account.addresses
  return shielded?.startsWith('utest1') && isZcashPaymentAddress(shielded, network)
    ? shielded
    : null
}
