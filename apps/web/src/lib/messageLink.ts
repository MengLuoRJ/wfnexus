export type MessageLinkTarget =
  | { kind: 'internal'; href: string }
  | { kind: 'external'; href: string }

export function resolveMessageLink(raw: string | null | undefined): MessageLinkTarget | null {
  const value = raw?.trim()
  if (!value) return null
  if (value.startsWith('/') && !value.startsWith('//') && !value.includes('\\')) {
    return { kind: 'internal', href: value }
  }
  try {
    const url = new URL(value)
    if (
      (url.protocol === 'http:' || url.protocol === 'https:') &&
      url.hostname &&
      !url.username &&
      !url.password
    ) {
      return { kind: 'external', href: value }
    }
  } catch {
    // Fall through.
  }
  return null
}
