import type { App } from 'vue'
import * as Sentry from '@sentry/vue'

export function resolveWebSentryDsn(value: string | undefined): string | undefined {
  const dsn = value?.trim()
  return dsn || undefined
}

export function setupSentry(app: App): void {
  const dsn = resolveWebSentryDsn(import.meta.env.VITE_SENTRY_DSN)
  if (!dsn) return

  try {
    Sentry.init({
      app,
      dsn,
      environment: import.meta.env.DEV ? 'development' : 'production',
      tracesSampleRate: 0,
      attachProps: false,
      dataCollection: {
        userInfo: false,
        cookies: false,
        httpHeaders: false,
        httpBodies: [],
        urlQueryParams: false,
        graphQL: { document: false, variables: false },
        genAI: { inputs: false, outputs: false },
        mcp: { inputs: false, outputs: false },
        stackFrameVariables: false,
      },
    })
  } catch (error) {
    console.warn('[sentry] 初始化失败，已跳过错误上报', error)
  }
}
