import { fileURLToPath } from 'node:url';
import { defineConfig } from 'vite';

// Resolve the workspace package straight from source so the demo builds without
// a separate package build step.
export default defineConfig({
  base: './',
  resolve: {
    alias: {
      '@skai-pay/js': fileURLToPath(new URL('../../packages/js/src/index.ts', import.meta.url)),
    },
  },
});
