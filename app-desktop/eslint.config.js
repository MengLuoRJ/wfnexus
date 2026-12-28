import tseslint from 'typescript-eslint'
import vue from 'eslint-plugin-vue'
import vitest from '@vitest/eslint-plugin'
import oxlint from 'eslint-plugin-oxlint'
import skipFormatting from 'eslint-config-prettier/flat'
import globals from 'globals'

export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/dist/**',
      '**/build/**',
      '**/release/**',
      '**/.cache/**',
      '**/.nuxt-ui/**',
      '**/auto-imports.d.ts',
      '**/components.d.ts',
      '**/public/models/**',
    ],
  },
  ...tseslint.configs.recommended,
  ...vue.configs['flat/essential'],
  {
    files: [
      'packages/desktop-main/**',
      'packages/desktop-preload/**',
      'scripts/**',
      '**/*.config.*',
    ],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['packages/desktop-preload/src/**', 'packages/desktop-renderer/src/**'],
    languageOptions: { globals: globals.browser },
  },
  {
    files: ['**/*.test.*', '**/*.spec.*', '**/__test__/**', '**/__tests__/**'],
    languageOptions: { globals: globals.node },
  },
  {
    files: ['**/*.vue'],
    languageOptions: { parserOptions: { parser: tseslint.parser } },
  },
  {
    ...vitest.configs.recommended,
    files: [
      'packages/desktop-main/**/*.test.ts',
      'packages/desktop-renderer/**/*.test.ts',
      'packages/desktop-renderer/**/*.spec.ts',
    ],
  },
  ...oxlint.buildFromOxlintConfigFile('.oxlintrc.json'),
  skipFormatting,
)
