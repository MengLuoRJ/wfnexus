import { readFileSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'

const rootManifest = JSON.parse(readFileSync(resolve('package.json'), 'utf8')) as {
  version: string
}

for (const manifestPath of [
  'packages/desktop-main/package.json',
  'packages/desktop-preload/package.json',
  'packages/desktop-renderer/package.json',
  'packages/desktop-shared/package.json',
]) {
  const full = resolve(manifestPath)
  const manifest = JSON.parse(readFileSync(full, 'utf8')) as { version: string }
  if (manifest.version !== rootManifest.version) {
    manifest.version = rootManifest.version
    writeFileSync(full, `${JSON.stringify(manifest, null, 2)}\n`, 'utf8')
  }
}
console.log(`Synced app package versions to ${rootManifest.version}`)
