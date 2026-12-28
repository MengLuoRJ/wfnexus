import { fileURLToPath, URL } from 'node:url'
import { cpSync, createReadStream, existsSync, readFileSync, statSync } from 'node:fs'
import { extname, join, resolve, sep } from 'node:path'

import { defineConfig, type Plugin } from 'vite'
import vue from '@vitejs/plugin-vue'
import vueDevTools from 'vite-plugin-vue-devtools'
import ui from '@nuxt/ui/vite'
import { visualizer } from 'rollup-plugin-visualizer'

import { localIconNames } from './scripts/local-icons.ts'

const PACKAGE_ROOT = fileURLToPath(new URL('.', import.meta.url))
const PROJECT_ROOT = join(PACKAGE_ROOT, '../..')
const WEB_PUBLIC_ROOT = join(PROJECT_ROOT, '../app-web/public')
const SHARED_ASSET_DIRS = ['codex', 'worldstate'] as const
const SHARED_ASSET_MIME: Record<string, string> = {
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.svg': 'image/svg+xml',
}

const electronVendorsCache = { chrome: '156', node: '24' }

// js-clipper 1.0.1 ships Latin-1 superscripts inside comments, which Rolldown rejects as invalid UTF-8.
function jsClipperEncodingFix(): Plugin {
  return {
    name: 'wf-js-clipper-latin1',
    enforce: 'pre',
    load(id) {
      const clean = id.split('?')[0] ?? id
      if (!clean.replaceAll('\\', '/').endsWith('/js-clipper/clipper.js')) return null
      const source = readFileSync(clean, 'latin1')
        .replaceAll('\u00b9', '^1')
        .replaceAll('\u00b2', '^2')
      return { code: source, map: null }
    },
  }
}

function sharedWebAssetsPlugin(): Plugin {
  let isBuild = false
  let outDir = ''
  return {
    name: 'wf-shared-web-assets',
    enforce: 'pre',
    configResolved(config) {
      isBuild = config.command === 'build'
      outDir = config.build.outDir
    },
    resolveId(source) {
      const clean = source.split('?')[0] ?? source
      if (!SHARED_ASSET_DIRS.some((dir) => clean.startsWith(`/${dir}/`))) return null
      return `\0wf-shared-asset:${clean}`
    },
    load(id) {
      if (!id.startsWith('\0wf-shared-asset:')) return null
      const url = id.slice('\0wf-shared-asset:'.length)
      return `export default ${JSON.stringify(url)}`
    },
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const rawUrl = (req.url ?? '').split('?')[0] ?? ''
        if (
          !SHARED_ASSET_DIRS.some((dir) => rawUrl === `/${dir}` || rawUrl.startsWith(`/${dir}/`))
        ) {
          next()
          return
        }
        let relativePath: string
        try {
          relativePath = decodeURIComponent(rawUrl.replace(/^\/+/, ''))
        } catch {
          next()
          return
        }
        const target = resolve(WEB_PUBLIC_ROOT, relativePath)
        if (!target.startsWith(WEB_PUBLIC_ROOT + sep)) {
          next()
          return
        }
        try {
          if (!statSync(target).isFile()) {
            next()
            return
          }
          res.statusCode = 200
          res.setHeader(
            'Content-Type',
            SHARED_ASSET_MIME[extname(target).toLowerCase()] ?? 'application/octet-stream',
          )
          res.setHeader('Cache-Control', 'no-cache')
          if (req.method === 'HEAD') {
            res.end()
            return
          }
          createReadStream(target).pipe(res)
        } catch {
          next()
        }
      })
    },
    closeBundle() {
      if (!isBuild || !outDir) return
      for (const dir of SHARED_ASSET_DIRS) {
        const source = join(WEB_PUBLIC_ROOT, dir)
        if (existsSync(source)) cpSync(source, join(outDir, dir), { recursive: true })
      }
      const notice = join(WEB_PUBLIC_ROOT, 'NOTICE.md')
      if (existsSync(notice)) cpSync(notice, join(outDir, 'NOTICE.md'))
    },
  }
}

export const uiIcons = {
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
  reload: 'i-tabler-refresh',
  search: 'i-tabler-search',
  stop: 'i-tabler-square',
  star: 'i-tabler-star',
  success: 'i-tabler-circle-check',
  system: 'i-tabler-device-desktop',
  tip: 'i-tabler-bulb',
  upload: 'i-tabler-upload',
  warning: 'i-tabler-alert-triangle',
} as const

export default defineConfig({
  mode: process.env.MODE,
  root: PACKAGE_ROOT,
  envDir: PROJECT_ROOT,
  base: '',
  publicDir: join(PACKAGE_ROOT, 'public'),
  server: {
    fs: { strict: true },
  },
  build: {
    sourcemap: false,
    target: `chrome${electronVendorsCache.chrome}`,
    outDir: 'dist',
    assetsDir: 'assets',
    minify: process.env.MODE !== 'development',
    rollupOptions: {
      input: join(PACKAGE_ROOT, 'index.html'),
      output: {
        manualChunks(id) {
          if (id.includes('@gutenye/ocr') || id.includes('onnxruntime-web')) return 'ocr'
          if (id.includes('@iconify') || id.includes('@nuxt/ui') || id.includes('reka-ui'))
            return 'ui'
          if (id.includes('better-auth')) return 'auth'
          return undefined
        },
      },
    },
    emptyOutDir: true,
    reportCompressedSize: true,
  },
  plugins: [
    sharedWebAssetsPlugin(),
    jsClipperEncodingFix(),
    vue(),
    process.env.NODE_ENV === 'development' ? vueDevTools() : undefined,
    ui({
      root: PACKAGE_ROOT,
      ui: { icons: uiIcons },
      icon: {
        clientBundle: {
          icons: localIconNames(PACKAGE_ROOT, uiIcons),
          scan: true,
        },
      },
      autoImport: {
        imports: ['vue', 'vue-router'],
        dirs: ['src/composables', 'src/stores', 'src/apis', 'src/utils'],
        resolvers: [],
        vueTemplate: true,
      },
    }),
    visualizer(),
  ],
  resolve: {
    dedupe: ['vue', 'vue-router', '@iconify/vue'],
    alias: [
      { find: /^onnxruntime-web$/, replacement: 'onnxruntime-web/wasm' },
      { find: '@', replacement: fileURLToPath(new URL('./src', import.meta.url)) },
    ],
  },
  optimizeDeps: {
    exclude: ['@gutenye/ocr-browser'],
  },
})
