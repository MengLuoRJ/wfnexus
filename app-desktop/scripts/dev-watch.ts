#!/usr/bin/env tsx

import electronPath from 'electron'
import { build, createServer, LogLevel, ViteDevServer } from 'vite'
import { spawn, type ChildProcess } from 'node:child_process'

const mode: 'production' | 'development' = (process.env.MODE =
  (process.env.MODE as 'production' | 'development') || 'development')
const logLevel: LogLevel = 'warn'

function setupMainPackageWatcher({ resolvedUrls }: ViteDevServer) {
  process.env.VITE_DEV_SERVER_URL = resolvedUrls?.local[0]

  let electronApp: ChildProcess | null = null

  return build({
    mode,
    logLevel,
    configFile: 'packages/desktop-main/vite.config.ts',
    build: { watch: {} },
    plugins: [
      {
        name: 'reload-app-on-main-package-change',
        async writeBundle() {
          if (electronApp !== null) {
            const previous = electronApp
            previous.removeListener('exit', process.exit)
            if (previous.exitCode === null && previous.signalCode === null) {
              await new Promise<void>((resolve, reject) => {
                const timeout = setTimeout(() => {
                  previous.removeListener('exit', stopped)
                  reject(new Error('Previous Electron process did not exit within 10 seconds'))
                }, 10_000)
                const stopped = () => {
                  clearTimeout(timeout)
                  resolve()
                }
                previous.once('exit', stopped)
                previous.kill('SIGINT')
              })
            }
            electronApp = null
          }

          electronApp = spawn(String(electronPath), ['--inspect', '.'], { stdio: 'inherit' })
          electronApp.addListener('exit', process.exit)
        },
      },
    ],
  })
}

async function setupPreloadPackageWatcher({ ws }: ViteDevServer) {
  let firstBuild = true
  let resolveReady: () => void
  let rejectReady: (error: unknown) => void
  const ready = new Promise<void>((resolve, reject) => {
    resolveReady = resolve
    rejectReady = reject
  })
  const watcher = await build({
    mode,
    logLevel,
    configFile: 'packages/desktop-preload/vite.config.ts',
    build: { watch: {} },
    plugins: [
      {
        name: 'reload-page-on-preload-package-change',
        buildEnd(error) {
          if (firstBuild && error) rejectReady(error)
        },
        writeBundle() {
          if (firstBuild) {
            firstBuild = false
            resolveReady()
            return
          }
          ws.send({ type: 'full-reload' })
        },
      },
    ],
  })
  await ready
  return watcher
}

const rendererWatchServer = await createServer({
  mode,
  logLevel,
  configFile: 'packages/desktop-renderer/vite.config.ts',
}).then((server) => server.listen())

await setupPreloadPackageWatcher(rendererWatchServer)
await setupMainPackageWatcher(rendererWatchServer)
