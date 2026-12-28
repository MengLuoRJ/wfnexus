/// <reference lib="webworker" />
import Ocr, {
  FileUtilsBase,
  ImageRawBase,
  registerBackend,
  type ImageRawData,
  type SizeOption,
} from '@gutenye/ocr-common'
import { splitIntoLineImages } from '@gutenye/ocr-common/splitIntoLineImages'
import { InferenceSession, env } from 'onnxruntime-web/wasm'
import type { OcrLineResult, OcrWorkerRequest, OcrWorkerResponse } from '@/lib/ocr-types'

const MODEL_BASE = '/models/ocr'
const MODELS = {
  detectionPath: `${MODEL_BASE}/ch_PP-OCRv4_det_infer.onnx`,
  recognitionPath: `${MODEL_BASE}/ch_PP-OCRv4_rec_infer.onnx`,
  dictionaryPath: `${MODEL_BASE}/ppocr_keys_v1.txt`,
}

env.wasm.numThreads = 1
env.wasm.proxy = false

class WorkerFileUtils extends FileUtilsBase {
  static override async read(url: string): Promise<string> {
    const response = await fetch(url)
    if (!response.ok) throw new Error(`Failed to load OCR dictionary: ${response.status}`)
    return response.text()
  }
}

class WorkerImageRaw extends ImageRawBase {
  data: Uint8ClampedArray
  private readonly canvas: OffscreenCanvas

  static async open(_url: string): Promise<WorkerImageRaw> {
    throw new Error('WorkerImageRaw.open is not supported; pass ImageRawData instead')
  }

  constructor({ data, width, height }: ImageRawData) {
    const copy = new Uint8ClampedArray(data)
    super({ data: copy, width, height })
    this.data = copy
    this.canvas = new OffscreenCanvas(width, height)
    const context = this.canvas.getContext('2d')
    if (!context) throw new Error('OffscreenCanvas 2D context is unavailable')
    context.putImageData(new ImageData(copy, width, height), 0, 0)
  }

  async resize({ width, height }: SizeOption): Promise<WorkerImageRaw> {
    if (width === undefined && height === undefined)
      throw new Error('resize requires width or height')
    const newWidth = width ?? Math.round((this.width / this.height) * height!)
    const newHeight = height ?? Math.round((this.height / this.width) * width!)
    const target = new OffscreenCanvas(newWidth, newHeight)
    const context = target.getContext('2d')
    if (!context) throw new Error('OffscreenCanvas 2D context is unavailable')
    context.drawImage(this.canvas, 0, 0, newWidth, newHeight)
    const imageData = context.getImageData(0, 0, newWidth, newHeight)
    return new WorkerImageRaw({ data: imageData.data, width: newWidth, height: newHeight })
  }

  async write(_path: string): Promise<void> {
    // Debug output is intentionally not persisted.
  }

  async drawBox(): Promise<this> {
    return this
  }
}

registerBackend({
  FileUtils: WorkerFileUtils,
  // The common package types the constructor through an abstract base; the worker class implements the same surface.
  ImageRaw: WorkerImageRaw as unknown as typeof ImageRawBase,
  InferenceSession,
  splitIntoLineImages,
  defaultModels: undefined,
})

interface RawLine {
  text?: string
  mean?: number
  score?: number
  box?: number[][]
  frame?: { left?: number; top?: number; width?: number; height?: number }
}

let ocrPromise: Promise<Ocr> | null = null

function getOcr(): Promise<Ocr> {
  if (!ocrPromise) {
    const created: Promise<Ocr> = Ocr.create({
      models: MODELS,
      onnxOptions: { executionProviders: ['wasm'] },
    }).catch((error: unknown) => {
      ocrPromise = null
      throw error
    })
    ocrPromise = created
    return created
  }
  return ocrPromise
}

function normalizeLines(lines: RawLine[]): OcrLineResult[] {
  const result: OcrLineResult[] = []
  for (const line of lines) {
    const text = (line.text ?? '').trim()
    if (!text) continue
    let x = 0
    let y = 0
    let width = 0
    let height = 0
    if (Array.isArray(line.box) && line.box.length >= 4) {
      const topLeft = line.box[0]
      const bottomRight = line.box[2]
      if (topLeft && bottomRight) {
        x = Math.min(topLeft[0] ?? 0, bottomRight[0] ?? 0)
        y = Math.min(topLeft[1] ?? 0, bottomRight[1] ?? 0)
        width = Math.abs((bottomRight[0] ?? 0) - (topLeft[0] ?? 0))
        height = Math.abs((bottomRight[1] ?? 0) - (topLeft[1] ?? 0))
      }
    } else if (line.frame) {
      x = line.frame.left ?? 0
      y = line.frame.top ?? 0
      width = line.frame.width ?? 0
      height = line.frame.height ?? 0
    }
    result.push({ text, score: line.score ?? line.mean ?? 1, x, y, width, height })
  }
  return result.sort((a, b) => a.y - b.y || a.x - b.x)
}

function dataUrlToBlob(dataUrl: string): Blob {
  const comma = dataUrl.indexOf(',')
  if (comma < 0) throw new Error('Invalid image data URL')
  const header = dataUrl.slice(0, comma)
  const body = dataUrl.slice(comma + 1)
  if (!header.includes(';base64')) throw new Error('Only base64 image data URLs are supported')
  const binary = atob(body)
  const bytes = new Uint8Array(binary.length)
  for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index)
  const mime = /^data:([^;,]+)/.exec(header)?.[1] ?? 'image/png'
  return new Blob([bytes], { type: mime })
}

async function decodeImage(dataUrl: string): Promise<ImageRawData> {
  const blob = dataUrlToBlob(dataUrl)
  const bitmap = await createImageBitmap(blob)
  try {
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height)
    const context = canvas.getContext('2d')
    if (!context) throw new Error('OffscreenCanvas 2D context is unavailable')
    context.drawImage(bitmap, 0, 0)
    const imageData = context.getImageData(0, 0, bitmap.width, bitmap.height)
    return { data: imageData.data, width: bitmap.width, height: bitmap.height }
  } finally {
    bitmap.close()
  }
}

async function handleRequest(request: OcrWorkerRequest): Promise<OcrWorkerResponse> {
  try {
    const image = await decodeImage(request.dataUrl)
    const ocr = await getOcr()
    const output = await ocr.detect(image)
    return {
      type: 'result',
      id: request.id,
      ok: true,
      lines: normalizeLines(output.texts as RawLine[]),
    }
  } catch (error) {
    return {
      type: 'result',
      id: request.id,
      ok: false,
      error: error instanceof Error ? error.message : String(error),
    }
  }
}

self.addEventListener('message', (event: MessageEvent<OcrWorkerRequest>) => {
  const request = event.data
  if (!request || request.type !== 'recognize') return
  void handleRequest(request).then((response) => {
    self.postMessage(response)
  })
})
