import { initWindowIpc } from './window.ipc'

export * from './window'
export * from './origin'
export { installApplicationProtocol, registerApplicationScheme } from './protocol'

export function initWindowModule(): void {
  initWindowIpc()
}
