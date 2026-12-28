import type { DesktopApi } from '@wfnexus/desktop-shared/types/desktop.type'

declare global {
  interface Window {
    wfnexus?: DesktopApi
  }
}

export {}
