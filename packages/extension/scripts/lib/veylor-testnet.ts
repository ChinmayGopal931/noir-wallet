import { createHash } from 'node:crypto'
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { isAbsolute, join, sep } from 'node:path'
import type { Plugin } from 'vite'

// Veylor testnet client v1. Pin the entire package, including lazy imports and WASM.
// Never fetch executable code or copy a provider's source directory into the wallet.
const CLIENT_SHA256 = '69015340ee42caa6e68a9128b4f0d7e26d1ce6d4e10e9a708ce488ed73d15eb3'

export function veylorTestnetClient(directory: string): Plugin {
  if (!isAbsolute(directory) || !lstatSync(directory).isDirectory()) {
    throw new Error('VEYLOR_TESTNET_CLIENT must point to a local client package')
  }
  return {
    name: 'veylor-testnet-client',
    apply: 'build',
    buildStart() {
      const digest = createHash('sha256')
      const files = new Map<string, Buffer>()
      const names = readdirSync(directory, { recursive: true, encoding: 'utf8' })
        .map(name => name.toString().split(sep).join('/'))
        .sort()
      for (const file of names) {
        const path = join(directory, file)
        const entry = lstatSync(path)
        if (entry.isDirectory()) continue
        if (!entry.isFile()) throw new Error('Unexpected file in Veylor client package')
        const bytes = readFileSync(path)
        digest.update(`${file}\0${bytes.length}\0`).update(bytes)
        files.set(file, bytes)
      }
      if (digest.digest('hex') !== CLIENT_SHA256) {
        throw new Error('Veylor testnet client integrity check failed')
      }
      for (const [name, source] of files) {
        this.emitFile({ type: 'asset', fileName: `veylor/${name}`, source })
      }
    }
  }
}
