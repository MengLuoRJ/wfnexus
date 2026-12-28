import { createRequire } from 'node:module'
import { existsSync } from 'node:fs'
import { join } from 'node:path'

const require = createRequire(import.meta.url)
const config = require('./electron-builder.json')
const electronVersion = require('electron/package.json').version
const rendererDist = join(import.meta.dirname, '..', 'desktop-renderer', 'dist')

export default {
  ...config,
  electronVersion,
  generateUpdatesFilesForAllChannels: false,
  detectUpdateChannel: false,
  async beforePack() {
    for (const required of [
      'index.html',
      'models/ocr/ch_PP-OCRv4_det_infer.onnx',
      'models/ocr/ch_PP-OCRv4_rec_infer.onnx',
      'models/ocr/ppocr_keys_v1.txt',
    ]) {
      const target = join(rendererDist, required)
      if (!existsSync(target)) {
        throw new Error(`Missing renderer asset before pack: ${target}`)
      }
    }
  },
}
