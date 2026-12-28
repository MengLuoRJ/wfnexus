import type { Router } from 'vue-router'
import { resolveMessageLink } from '@/lib/messageLink'

export function openNotificationLink(router: Router, link: string | null | undefined): void {
  const target = resolveMessageLink(link)
  if (!target) return
  if (target.kind === 'internal') {
    void router.push(target.href)
  } else {
    window.open(target.href, '_blank', 'noopener,noreferrer')
  }
}
