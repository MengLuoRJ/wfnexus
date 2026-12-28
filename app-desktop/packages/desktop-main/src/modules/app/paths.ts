import { app } from 'electron'
import { existsSync, mkdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'

export interface ApplicationPaths {
  dataDir: string
  logsDir: string
  portable: boolean
}

let paths: ApplicationPaths | null = null

function detectPortable(): { portable: boolean; exeDir: string } {
  const exeDir = process.env.PORTABLE_EXECUTABLE_DIR || dirname(process.execPath)
  const portable =
    Boolean(process.env.PORTABLE_EXECUTABLE_DIR) ||
    process.env.WFNEXUS_PORTABLE === '1' ||
    existsSync(join(exeDir, 'portable.flag'))
  return { portable, exeDir }
}

export function initializeApplicationPaths(): ApplicationPaths {
  if (paths) return paths
  const detected = detectPortable()
  const fallbackName = app.isPackaged ? 'WFNexus' : 'WFNexus Dev'
  const explicit = process.env.WFNEXUS_DATA_DIR?.trim()
  const dataDir = explicit
    ? resolve(explicit)
    : detected.portable
      ? join(detected.exeDir, 'data')
      : join(app.getPath('appData'), fallbackName)
  const logsDir = join(dataDir, 'logs')
  mkdirSync(dataDir, { recursive: true })
  mkdirSync(logsDir, { recursive: true })
  app.setPath('userData', dataDir)
  paths = { dataDir, logsDir, portable: detected.portable }
  return paths
}

export function getApplicationPaths(): ApplicationPaths {
  if (!paths) return initializeApplicationPaths()
  return paths
}

export function resolveResourcePath(fileName: string): string {
  const candidates = app.isPackaged
    ? [join(process.resourcesPath, fileName), join(process.resourcesPath, 'resources', fileName)]
    : [
        join(app.getAppPath(), 'packages', 'desktop-main', 'resources', fileName),
        join(app.getAppPath(), 'packages', 'desktop-main', 'buildResources', fileName),
      ]
  return candidates.find((candidate) => existsSync(candidate)) ?? candidates[0] ?? fileName
}
