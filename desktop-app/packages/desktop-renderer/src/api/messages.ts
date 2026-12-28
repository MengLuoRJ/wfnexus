import { http, getHttpStatus } from './http'
import type { MessageKind, MessagesResponse } from '@wfnexus/api-schema/messages'
export type * from '@wfnexus/api-schema/messages'

export async function fetchMessages(options: {
  page?: number
  status?: 'all' | 'unread'
  kind?: MessageKind
}): Promise<MessagesResponse> {
  const { data } = await http.get<MessagesResponse>('/api/v1/messages', {
    params: {
      page: options.page ?? 1,
      status: options.status ?? 'all',
      ...(options.kind ? { kind: options.kind } : {}),
    },
  })
  return data
}

export async function markMessageRead(id: string, read: boolean): Promise<{ ok: true }> {
  const { data } = await http.post<{ ok: true }>(
    `/api/v1/messages/${encodeURIComponent(id)}/${read ? 'read' : 'unread'}`,
  )
  return data
}

export async function markAllMessagesRead(): Promise<{
  ok: true
  updated: number
  unreadCount: 0
}> {
  const { data } = await http.post<{ ok: true; updated: number; unreadCount: 0 }>(
    '/api/v1/messages/read-all',
  )
  return data
}

export function isMessageNotFoundError(error: unknown): boolean {
  return getHttpStatus(error) === 404
}
