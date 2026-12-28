/**
 * Run inside the real Electron runtime so Vite targets match the runtime, not the host Node.
 * @example ELECTRON_RUN_AS_NODE=1 electron scripts/update-electron-vendors.js
 */
import { existsSync, mkdirSync, writeFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

const versions = process.versions
if (!versions.electron || !versions.chrome) {
  throw new Error(
    'Run this script with ELECTRON_RUN_AS_NODE=1 electron scripts/update-electron-vendors.js',
  )
}
const chrome = versions.chrome.split('.')[0]
const node = versions.node.split('.')[0]
const cachePath = resolve('packages/desktop-main/.electron-vendors.cache.json')
mkdirSync(dirname(cachePath), { recursive: true })
writeFileSync(cachePath, JSON.stringify({ chrome, node }))
if (existsSync('packages/desktop-renderer')) {
  writeFileSync(resolve('packages/desktop-renderer/.browserslistrc'), `Chrome ${chrome}`, 'utf8')
}
writeFileSync(resolve('.browserslistrc'), `Chrome ${chrome}`, 'utf8')
console.log(`Electron ${versions.electron} -> Node ${node}, Chrome ${chrome}`)
