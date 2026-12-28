import { beforeEach, describe, expect, it, vi } from 'vitest'

type InvokeFn = (...args: unknown[]) => Promise<unknown>
type SubscribeFn = (channel: string, handler: (...args: unknown[]) => void) => void
type UnsubscribeFn = (channel: string, handler: (...args: unknown[]) => void) => void

const handlers = new Map<string, (...args: unknown[]) => void>()
const invokeMock = vi.fn<InvokeFn>()
const onMock = vi.fn<SubscribeFn>((channel, handler) => {
  handlers.set(channel, handler)
})
const removeListenerMock = vi.fn<UnsubscribeFn>((channel) => {
  handlers.delete(channel)
})

vi.mock('electron', () => ({
  ipcRenderer: {
    invoke: invokeMock,
    on: onMock,
    removeListener: removeListenerMock,
  },
}))

const { invoke, subscribeTyped } = await import('../ipc-common')

describe('preload IPC transport', () => {
  beforeEach(() => {
    handlers.clear()
    invokeMock.mockReset()
    onMock.mockClear()
    removeListenerMock.mockClear()
  })

  it('passes through valid IPC results', async () => {
    invokeMock.mockResolvedValue({ ok: true, data: { value: 1 } })
    await expect(invoke<{ value: number }>('demo:get')).resolves.toEqual({
      ok: true,
      data: { value: 1 },
    })
    expect(invokeMock).toHaveBeenCalledWith('demo:get')
  })

  it('normalizes malformed main responses', async () => {
    invokeMock.mockResolvedValue({ nope: true })
    await expect(invoke('demo:get')).resolves.toMatchObject({
      ok: false,
      error: { code: 'P003' },
    })
  })

  it('normalizes transport exceptions', async () => {
    invokeMock.mockRejectedValue(new Error('destroyed'))
    await expect(invoke('demo:get')).resolves.toMatchObject({
      ok: false,
      error: { code: 'P002' },
    })
  })

  it('strips Electron event objects from subscriptions and unsubscribes cleanly', () => {
    const listener = vi.fn<(value: { value: number }) => void>()
    const stop = subscribeTyped<{ value: number }>('demo:event', listener)
    const registered = handlers.get('demo:event')
    expect(registered).toBeTypeOf('function')
    registered?.({ sender: 'electron' }, { value: 2 })
    expect(listener).toHaveBeenCalledWith({ value: 2 })
    stop()
    expect(removeListenerMock).toHaveBeenCalledWith('demo:event', registered)
  })
})
