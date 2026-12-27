import { readdirSync, statSync, writeFileSync } from 'node:fs'
import { join, relative, sep } from 'node:path'
import { fileURLToPath, URL } from 'node:url'

import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import ui from '@nuxt/ui/vite'

const tablerIcons = {
  arrowDown: 'i-tabler-arrow-down',
  arrowLeft: 'i-tabler-arrow-left',
  arrowRight: 'i-tabler-arrow-right',
  arrowUp: 'i-tabler-arrow-up',
  caution: 'i-tabler-alert-circle',
  check: 'i-tabler-check',
  chevronDoubleLeft: 'i-tabler-chevrons-left',
  chevronDoubleRight: 'i-tabler-chevrons-right',
  chevronDown: 'i-tabler-chevron-down',
  chevronLeft: 'i-tabler-chevron-left',
  chevronRight: 'i-tabler-chevron-right',
  chevronUp: 'i-tabler-chevron-up',
  close: 'i-tabler-x',
  copy: 'i-tabler-copy',
  copyCheck: 'i-tabler-copy-check',
  dark: 'i-tabler-moon',
  drag: 'i-tabler-grip-vertical',
  edit: 'i-tabler-pencil',
  ellipsis: 'i-tabler-dots',
  error: 'i-tabler-circle-x',
  external: 'i-tabler-arrow-up-right',
  eye: 'i-tabler-eye',
  eyeOff: 'i-tabler-eye-off',
  file: 'i-tabler-file',
  folder: 'i-tabler-folder',
  folderOpen: 'i-tabler-folder-open',
  hash: 'i-tabler-hash',
  info: 'i-tabler-info-circle',
  light: 'i-tabler-sun',
  loading: 'i-tabler-loader-2',
  menu: 'i-tabler-menu-2',
  minus: 'i-tabler-minus',
  panelClose: 'i-tabler-layout-sidebar-left-collapse',
  panelOpen: 'i-tabler-layout-sidebar-left-expand',
  plus: 'i-tabler-plus',
  reload: 'i-tabler-rotate-clockwise-2',
  search: 'i-tabler-search',
  stop: 'i-tabler-square',
  star: 'i-tabler-star',
  success: 'i-tabler-circle-check',
  system: 'i-tabler-device-desktop',
  tip: 'i-tabler-bulb',
  trash: 'i-tabler-trash',
  upload: 'i-tabler-upload',
  warning: 'i-tabler-alert-triangle',
}

function walkFiles(dir: string, base = dir): string[] {
  const out: string[] = []
  for (const name of readdirSync(dir)) {
    const full = join(dir, name)
    if (statSync(full).isDirectory()) out.push(...walkFiles(full, base))
    else out.push(relative(base, full).split(sep).join('/'))
  }
  return out
}

function offlinePrecachePlugin(): Plugin {
  let outDir = 'dist'
  return {
    name: 'wfnexus-offline-precache',
    apply: 'build',
    configResolved(config) {
      outDir = config.build.outDir
    },
    closeBundle() {
      try {
        const files = walkFiles(outDir).filter((file) => !['sw.js', 'precache-manifest.json'].includes(file))
        writeFileSync(join(outDir, 'precache-manifest.json'), JSON.stringify(files))
      } catch {
        // Building without an output directory (e.g. type-check only) is fine.
      }
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [
    vue(),
    offlinePrecachePlugin(),
    ui({
      ui: { icons: tablerIcons },
      icon: {
        clientBundle: {
          scan: {
            globInclude: ['src/**/*.{vue,ts,tsx}'],
            globExclude: ['node_modules', 'dist', 'coverage', 'test', 'tests'],
          },
          sizeLimitKb: 512,
        },
      },
    }),
  ],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  server: {
    proxy: {
      '/api': {
        target: process.env.VITE_DEV_PROXY_TARGET ?? 'http://localhost:3000',
        changeOrigin: true,
      },
    },
  },
})
