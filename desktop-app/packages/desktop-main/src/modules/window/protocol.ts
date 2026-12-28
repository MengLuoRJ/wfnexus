import { app, protocol } from 'electron'
import { readFile, realpath } from 'node:fs/promises'
import { extname, join, relative, isAbsolute, sep } from 'node:path'
import { resolveServerApiBase } from '@wfnexus/desktop-shared/config/server'
import { APPLICATION_HOST, APPLICATION_SCHEME, applicationResourcePath } from './origin'

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.wasm': 'application/wasm',
  '.onnx': 'application/octet-stream',
}

function contentSecurityPolicy(): string {
  const apiBase = resolveServerApiBase(
    import.meta.env.DEV,
    import.meta.env.VITE_API_URL as string | undefined,
  )
  return [
    "default-src 'none'",
    // OpenCV.js (used by the local OCR worker) compiles generated functions at runtime.
    "script-src 'self' 'wasm-unsafe-eval' 'unsafe-eval'",
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob: https:",
    "font-src 'self' data:",
    `connect-src 'self' ${apiBase}`,
    "media-src 'self' blob:",
    "worker-src 'self' blob:",
    "object-src 'none'",
    "base-uri 'none'",
    "frame-src 'none'",
    "frame-ancestors 'none'",
    "form-action 'none'",
  ].join('; ')
}

export function registerApplicationScheme(): void {
  protocol.registerSchemesAsPrivileged([
    {
      scheme: APPLICATION_SCHEME,
      privileges: {
        standard: true,
        secure: true,
        supportFetchAPI: true,
        corsEnabled: true,
        stream: true,
      },
    },
  ])
}

export function installApplicationProtocol(): void {
  const policy = contentSecurityPolicy()
  const root = join(app.getAppPath(), 'packages', 'desktop-renderer', 'dist')
  protocol.handle(APPLICATION_SCHEME, async (request) => {
    try {
      if (request.method !== 'GET' && request.method !== 'HEAD') {
        return new Response(null, { status: 405 })
      }
      const url = new URL(request.url)
      if (url.hostname !== APPLICATION_HOST) return new Response(null, { status: 403 })
      const path = applicationResourcePath(root, request.url)
      const [actualRoot, actual] = await Promise.all([realpath(root), realpath(path)])
      const rel = relative(actualRoot, actual)
      if (isAbsolute(rel) || rel === '..' || rel.startsWith('..' + sep)) {
        return new Response(null, { status: 403 })
      }
      const body = request.method === 'HEAD' ? null : await readFile(actual)
      return new Response(body, {
        headers: {
          'Content-Type': MIME_TYPES[extname(path).toLowerCase()] ?? 'application/octet-stream',
          'Content-Security-Policy': policy,
          'Referrer-Policy': 'no-referrer',
          'X-Content-Type-Options': 'nosniff',
          'Cache-Control':
            app.isPackaged && extname(path).toLowerCase() !== '.html'
              ? 'public, max-age=31536000, immutable'
              : 'no-cache',
        },
      })
    } catch {
      return new Response(null, { status: 404 })
    }
  })
}
