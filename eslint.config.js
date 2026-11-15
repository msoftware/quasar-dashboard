import js from '@eslint/js'
import globals from 'globals'
import pluginVue from 'eslint-plugin-vue'
import tseslint from 'typescript-eslint'
import vueI18n from '@intlify/eslint-plugin-vue-i18n'
import prettierSkipFormatting from '@vue/eslint-config-prettier/skip-formatting'

export default tseslint.config(
  {
    ignores: [
      // Java; only the frontends of the examples are linted. First in the list, so the patterns
      // below still apply inside those frontends (later patterns win over the re-includes).
      'backend/**/*',
      '!backend/examples/',
      '!backend/examples/*/',
      '!backend/examples/*/frontend/',
      '!backend/examples/*/frontend/**',
      '**/node_modules/**',
      '**/dist/**',
      '**/.quasar/**',
      '**/coverage/**',
      'test-results/**',
      '**/quasar.config.*.temporary.compiled*',
      'apps/demo/public/mockServiceWorker.js',
      '**/__screenshots__/**',
    ],
  },

  js.configs.recommended,
  ...tseslint.configs.recommended,
  ...pluginVue.configs['flat/recommended'],

  {
    files: ['**/*.vue'],
    languageOptions: {
      parserOptions: {
        parser: tseslint.parser,
        extraFileExtensions: ['.vue'],
        sourceType: 'module',
      },
    },
  },

  {
    languageOptions: {
      ecmaVersion: 'latest',
      sourceType: 'module',
      globals: {
        ...globals.browser,
        ...globals.node,
      },
    },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/consistent-type-imports': ['error', { fixStyle: 'inline-type-imports' }],
      '@typescript-eslint/no-unused-vars': [
        'error',
        { argsIgnorePattern: '^_', varsIgnorePattern: '^_', caughtErrors: 'none' },
      ],
      '@typescript-eslint/ban-ts-comment': [
        'error',
        { 'ts-expect-error': 'allow-with-description', 'ts-ignore': 'allow-with-description' },
      ],
      'no-eval': 'error',
      'no-implied-eval': 'error',
      'no-new-func': 'error',
      'prefer-promise-reject-errors': 'off',
      'vue/v-slot-style': ['warn', 'shorthand'],
      'vue/multi-word-component-names': 'off',
      // the only allowed v-html is the sanitized markdown renderer (it carries an eslint-disable)
      'vue/no-v-html': 'error',
      'vue/require-default-prop': 'off',
    },
  },

  // Library: no hard-coded UI texts, grid library only behind the DashboardGrid adapter
  {
    files: ['packages/dashboard/src/**/*.vue'],
    plugins: { '@intlify/vue-i18n': vueI18n },
    settings: { 'vue-i18n': { messageSyntaxVersion: '^11.0.0' } },
    rules: {
      '@intlify/vue-i18n/no-raw-text': [
        'error',
        {
          ignoreNodes: ['q-icon', 'v-chart'],
          ignorePattern: '^[-#/:·•…,.()%+×*=<>|\\s\\d]+$',
          ignoreText: ['ABC', '—', '–', '∑', 'Σ'],
        },
      ],
    },
  },
  {
    files: ['packages/dashboard/src/**/*.{ts,vue}'],
    ignores: ['packages/dashboard/src/components/dashboard/DashboardGrid.vue'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          paths: [
            {
              name: 'grid-layout-plus',
              message: 'Use components/dashboard/DashboardGrid.vue (adapter).',
            },
            {
              name: 'echarts',
              message: 'Import from echarts/core and register modules in viz/echarts.ts.',
            },
          ],
          patterns: [
            {
              group: ['**/apps/**'],
              message: 'The library must not import from apps/.',
            },
            {
              regex: '^@jentsch/mock-backend(?!/shared/)',
              message:
                'The library must not import from the mock backend (except shared/time-range).',
            },
          ],
        },
      ],
    },
  },

  // Demo app (Quasar): allow process.env in the config file
  {
    files: ['apps/demo/quasar.config.ts'],
    languageOptions: { globals: { process: 'readonly' } },
  },

  // Tests and fixtures
  {
    files: ['**/test/**/*.{ts,vue}', '**/e2e/**/*.ts', '**/docs-shots/**/*.ts'],
    rules: {
      'no-empty-pattern': 'off',
    },
  },

  prettierSkipFormatting,
)
