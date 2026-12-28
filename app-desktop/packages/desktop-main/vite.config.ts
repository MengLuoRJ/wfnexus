import { join } from 'node:path'
import { UserConfig } from 'vite'

import electronVendorsCache from './.electron-vendors.cache.json' with { type: 'json' }

const PACKAGE_ROOT = import.meta.dirname
const PROJECT_ROOT = join(PACKAGE_ROOT, '../..')

const config: UserConfig = {
  mode: process.env.MODE,
  root: PACKAGE_ROOT,
  envDir: PROJECT_ROOT,
  define: {
    __WFNEXUS_DEV_SERVER_URL__: JSON.stringify(process.env.VITE_DEV_SERVER_URL ?? ''),
  },
  resolve: {
    alias: {
      '@/': join(PACKAGE_ROOT, 'src') + '/',
    },
  },
  build: {
    ssr: true,
    sourcemap: false,
    target: `node${electronVendorsCache.node}`,
    outDir: 'dist',
    assetsDir: '.',
    minify: process.env.MODE !== 'development',
    lib: {
      entry: {
        index: 'src/index.ts',
      },
      formats: ['es'],
    },
    rollupOptions: {
      output: {
        entryFileNames: '[name].js',
      },
    },
    emptyOutDir: true,
    reportCompressedSize: true,
  },
}

export default config
