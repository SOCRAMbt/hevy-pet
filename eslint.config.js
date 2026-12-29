import js from '@eslint/js';
import globals from 'globals';
export default [
  { ignores: ['demo/**', 'dist/**', 'node_modules/**', 'test-results/**', 'playwright-report/**', '.oficina/**'] },
  js.configs.recommended,
  { files: ['**/*.{js,mjs}'], languageOptions: { ecmaVersion: 'latest', sourceType: 'module', globals: { ...globals.node } } },
  { files: ['public/**/*.js'], languageOptions: { globals: { ...globals.browser } } },
  { files: ['test/e2e/**/*.js'], languageOptions: { globals: { ...globals.node, ...globals.browser } } },
];
