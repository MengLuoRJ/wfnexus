export interface OcrLineResult {
  text: string
  score: number
  x: number
  y: number
  width: number
  height: number
}

export interface OcrWorkerRequest {
  type: 'recognize'
  id: string
  dataUrl: string
}

export interface OcrWorkerResponse {
  type: 'result'
  id: string
  ok: boolean
  lines?: OcrLineResult[]
  error?: string
}
