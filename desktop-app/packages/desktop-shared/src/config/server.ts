export const DEFAULT_DEV_API_ORIGIN = 'http://localhost:3000'
export const DEFAULT_PROD_API_ORIGIN = 'https://api.wfnexus.net'

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '[::1]'
}

export function resolveServerApiBase(isDev: boolean, configured?: string): string {
  const value =
    (configured ?? '').trim() || (isDev ? DEFAULT_DEV_API_ORIGIN : DEFAULT_PROD_API_ORIGIN)
  let url: URL
  try {
    url = new URL(value)
  } catch (cause) {
    throw new Error(`Invalid API origin: ${value}`, { cause })
  }
  if (
    url.origin !== value.replace(/\/$/, '') ||
    url.pathname !== '/' ||
    url.search ||
    url.hash ||
    url.username ||
    url.password
  ) {
    throw new Error(
      'API origin must be an exact origin without path, query, fragment or credentials',
    )
  }
  if (url.protocol === 'https:') return url.origin
  if (
    (isDev || Boolean(configured?.trim())) &&
    url.protocol === 'http:' &&
    isLoopbackHost(url.hostname)
  ) {
    return url.origin
  }
  throw new Error('Production API origin must use HTTPS')
}
