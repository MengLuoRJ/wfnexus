/**
 * Public API contract types for the `messages` module.
 * Generated from wfnexus-server/src/public-api/messages.ts — do not edit by hand.
 */

export type MessageKind = 'system' | 'announcement' | 'order' | 'community' | 'security'

export interface MessageItem {
  id: string
  kind: MessageKind
  title: string
  body: string
  link: string | null
  metadata: Record<string, unknown>
  createdAt: string
  readAt: string | null
  read: boolean
}

export interface MessagesResponse {
  items: MessageItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  unreadCount: number
  serverTime: string
}
