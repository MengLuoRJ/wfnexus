import { http } from './http'

export type ExportScope = 'account' | 'global' | 'cn'

export interface RequestDeletionInput {
  confirmation: string
  twoFactorCode?: string
  twoFactorMethod?: 'totp' | 'backup'
}

export interface RequestDeletionResponse {
  pending: true
  requestId: string
  requestedAt: string
  scheduledDeleteAt: string
}

export interface CancelDeletionResponse {
  canceled: true
  requestId: string
  requestedAt: string
  canceledAt: string
}

export async function requestAccountDeletion(
  input: RequestDeletionInput,
): Promise<RequestDeletionResponse> {
  const { data } = await http.post<RequestDeletionResponse>('/api/v1/account/deletion', input)
  return data
}

export async function cancelAccountDeletion(): Promise<CancelDeletionResponse> {
  const { data } = await http.post<CancelDeletionResponse>('/api/v1/account/deletion/cancel')
  return data
}

function parseFilename(disposition: string | undefined, fallback: string): string {
  if (!disposition) return fallback
  const utf8 = /filename\*=UTF-8''([^;]+)/i.exec(disposition)
  if (utf8?.[1]) {
    try {
      return decodeURIComponent(utf8[1])
    } catch {
      return utf8[1]
    }
  }
  const plain = /filename="?([^";]+)"?/i.exec(disposition)
  return plain?.[1] ?? fallback
}

export async function downloadAccountExport(scope: ExportScope): Promise<void> {
  const response = await http.get<Blob>('/api/v1/account/export', {
    params: { scope },
    responseType: 'blob',
  })
  const fallback = `wfnexus-${scope}.json`
  const filename = parseFilename(response.headers['content-disposition'], fallback)
  const url = URL.createObjectURL(response.data)
  try {
    const anchor = document.createElement('a')
    anchor.href = url
    anchor.download = filename
    anchor.rel = 'noopener'
    document.body.appendChild(anchor)
    anchor.click()
    anchor.remove()
  } finally {
    window.setTimeout(() => URL.revokeObjectURL(url), 1000)
  }
}
