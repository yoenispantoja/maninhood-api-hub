// Configuración única de lint para todo el monorepo (flat config).
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/node_modules/', '**/dist/', '**/.wrangler/', '**/.angular/', '**/public/vendor/', '**/public/widgets/', '**/worker-configuration.d.ts'] },
  js.configs.recommended,
  ...tseslint.configs.strict,
  {
    rules: {
      // Evita que se cuelen trazas de depuración en el Worker público.
      'no-console': ['error', { allow: ['warn', 'error'] }],
      // Permite descartar propiedades con desestructuración ({ $schema, ...resto }).
      '@typescript-eslint/no-unused-vars': ['error', { ignoreRestSiblings: true }],
      // Los componentes Angular de solo plantilla son clases vacías con decorador.
      '@typescript-eslint/no-extraneous-class': ['error', { allowWithDecorator: true }],
    },
  },
  {
    // Scripts de línea de comandos (y el que ZonaDeStrike copia a su flujo): pueden escribir en consola y usan globales de Node.
    files: ['**/scripts/**', 'documentacion/**/*.mjs'],
    languageOptions: { globals: { console: 'readonly', process: 'readonly', fetch: 'readonly', AbortSignal: 'readonly', setTimeout: 'readonly' } },
    rules: { 'no-console': 'off' },
  },
);
