export interface SubmissionAuditDto {
  ipAddress: string | null
  userAgent: string | null
  platform: string | null
  submittedAt: string
  action: string
}
