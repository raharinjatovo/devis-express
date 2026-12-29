import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/', 'node_modules/', 'playwright-report/', 'test-results/', '.superpowers/'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  { files: ['scripts/*.mjs'], languageOptions: { globals: { Buffer: 'readonly', process: 'readonly' } } },
  { rules: { '@typescript-eslint/no-explicit-any': 'error' } },
);
