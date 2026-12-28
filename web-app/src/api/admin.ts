import { http } from './http'

export type ClientPlatform =
  | 'web'
  | 'miniapp'
  | 'desktop'
  | 'app_android'
  | 'app_ios'
  | 'app_harmony'

export type Audience = 'anonymous' | 'authenticated'

export interface AnalyticsSegment {
  platform: ClientPlatform
  audience: Audience
  key: string
  online: number
}

export interface DailySegment {
  platform: ClientPlatform
  audience: Audience
  key: string
  uniqueVisitors: number
  pageViews: number
}

export interface DailyAnalytics {
  date: string
  uniqueVisitors: number
  pageViews: number
  segments: DailySegment[]
}

export interface RealtimeAnalytics {
  onlineTotal: number
  anonymousOnline: number
  authenticatedOnline: number
  segments: AnalyticsSegment[]
  windowSeconds: number
  serverTime: string
}

export interface UserRegistrationPoint {
  date: string
  newUsers: number
}

export interface UserAnalytics {
  totalUsers: number
  verifiedUsers: number
  newToday: number
  newInRange: number
  series: UserRegistrationPoint[]
}

export interface AdminAnalyticsOverview {
  days: number
  windowSeconds: number
  realtime: RealtimeAnalytics
  users: UserAnalytics
  daily: DailyAnalytics[]
  serverTime: string
}

export interface AdminSentMessage {
  id: string
  kind: string
  title: string
  body: string
  link: string | null
  createdAt: string
  recipientCount: number
  readCount: number
}

export interface AdminMessagesResponse {
  items: AdminSentMessage[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export interface AdminMessageInput {
  kind: string
  title: string
  body: string
  link?: string
  target: 'all' | 'email'
  email?: string
}

export interface AdminLoginRecord {
  id: string
  userId: string
  email: string
  nickname: string | null
  ipAddress: string | null
  userAgent: string | null
  createdAt: string
}

export interface AdminLoginHistoryResponse {
  items: AdminLoginRecord[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  serverTime: string
}

export interface AdminAuditLogRecord {
  id: string
  action: string
  actorType: string
  actorUserId: string | null
  actorLabel: string | null
  actorDetail: string | null
  targetUserId: string | null
  targetLabel: string | null
  targetDetail: string | null
  ipAddress: string | null
  userAgent: string | null
  platform: string | null
  metadata: Record<string, unknown>
  createdAt: string
}

export interface AdminAuditLogResponse {
  items: AdminAuditLogRecord[]
  total: number
  page: number
  pageSize: number
  totalPages: number
  serverTime: string
}

export interface FeedbackReply {
  id: string
  body: string
  createdAt: string
  byEmail: string
  byName: string
}

export interface FeedbackItem {
  id: string
  subject: string
  body: string
  createdAt: string
  category: string
  status: 'open' | 'resolved'
  submitterId: string
  submitterEmail: string
  replies: FeedbackReply[]
}

export interface AdminFeedbackResponse {
  items: FeedbackItem[]
  total: number
  page: number
  pageSize: number
  totalPages: number
}

export async function fetchAdminRealtime(): Promise<RealtimeAnalytics> {
  const { data } = await http.get<RealtimeAnalytics>('/api/v1/admin/analytics/realtime')
  return data
}

export async function fetchAdminOverview(days: number): Promise<AdminAnalyticsOverview> {
  const { data } = await http.get<AdminAnalyticsOverview>('/api/v1/admin/analytics/overview', {
    params: { days },
  })
  return data
}

export async function fetchAdminMessages(page = 1): Promise<AdminMessagesResponse> {
  const { data } = await http.get<AdminMessagesResponse>('/api/v1/admin/messages', {
    params: { page },
  })
  return data
}

export async function sendAdminMessage(
  input: AdminMessageInput,
): Promise<{ ok: true; id: string; recipientCount: number }> {
  const { data } = await http.post<{ ok: true; id: string; recipientCount: number }>(
    '/api/v1/admin/messages',
    input,
  )
  return data
}

export async function fetchAdminLoginHistory(page = 1): Promise<AdminLoginHistoryResponse> {
  const { data } = await http.get<AdminLoginHistoryResponse>('/api/v1/admin/audit/logins', {
    params: { page },
  })
  return data
}

export async function fetchAdminAuditLogs(input: {
  page?: number
  prefix?: string
} = {}): Promise<AdminAuditLogResponse> {
  const { data } = await http.get<AdminAuditLogResponse>('/api/v1/admin/audit/logs', {
    params: {
      page: input.page ?? 1,
      ...(input.prefix ? { prefix: input.prefix } : {}),
    },
  })
  return data
}

export async function fetchAdminFeedback(
  status: 'open' | 'resolved' | 'all',
  page = 1,
): Promise<AdminFeedbackResponse> {
  const { data } = await http.get<AdminFeedbackResponse>('/api/v1/admin/feedback', {
    params: { status, page },
  })
  return data
}

export async function replyAdminFeedback(
  id: string,
  input: { body: string; resolve?: boolean },
): Promise<{ feedback: FeedbackItem }> {
  const { data } = await http.post<{ feedback: FeedbackItem }>(
    `/api/v1/admin/feedback/${encodeURIComponent(id)}/reply`,
    input,
  )
  return data
}

export async function setAdminFeedbackStatus(
  id: string,
  status: 'open' | 'resolved',
): Promise<{ feedback: FeedbackItem }> {
  const { data } = await http.patch<{ feedback: FeedbackItem }>(
    `/api/v1/admin/feedback/${encodeURIComponent(id)}/status`,
    { status },
  )
  return data
}

export async function submitFeedback(input: {
  category: string
  subject: string
  body: string
}): Promise<{ ok: true; id: string }> {
  const { data } = await http.post<{ ok: true; id: string }>('/api/v1/feedback', input)
  return data
}

export async function fetchMyFeedback(page = 1): Promise<AdminFeedbackResponse> {
  const { data } = await http.get<AdminFeedbackResponse>('/api/v1/feedback', {
    params: { page },
  })
  return data
}

export async function fetchMyFeedbackDetail(id: string): Promise<{ feedback: FeedbackItem }> {
  const { data } = await http.get<{ feedback: FeedbackItem }>(
    `/api/v1/feedback/${encodeURIComponent(id)}`,
  )
  return data
}
