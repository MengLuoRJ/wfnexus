import { access, readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const packageRoot = fileURLToPath(new URL('../', import.meta.url))
const manifest = JSON.parse(await readFile(resolve(packageRoot, 'package.json'), 'utf8'))
const rootManifest = JSON.parse(await readFile(resolve(packageRoot, '../../package.json'), 'utf8'))
for (const [name, entry] of [
  ['desktop-main', 'dist/index.js'],
  ['desktop-preload', '../desktop-preload/dist/index.cjs'],
  ['desktop-renderer', '../desktop-renderer/dist/index.html'],
  ['ocr-models', '../desktop-renderer/dist/models/ocr/ch_PP-OCRv4_det_infer.onnx'],
]) {
  try {
    await access(resolve(packageRoot, entry))
  } catch (cause) {
    throw new Error(`Missing ${name} build output. Run pnpm build from the workspace root.`, {
      cause,
    })
  }
}
if (manifest.version !== rootManifest.version) {
  throw new Error('App version is not synchronized. Run pnpm build:app:prepare.')
}
console.log('App build outputs and version verified')
