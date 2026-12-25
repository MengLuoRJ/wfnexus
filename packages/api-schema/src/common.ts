/**
 * Public API contract types for the `common` module.
 * Generated from wfnexus-server/src/public-api/common.ts — do not edit by hand.
 */

export type ApiRealm = 'global' | 'cn'

export interface ApiErrorDetail {
  code: string
  message: string
  details?: unknown
}

export interface ApiErrorResponse {
  error: ApiErrorDetail
}
