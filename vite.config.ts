import react from '@vitejs/plugin-react';
import { defaultClientConditions, defaultServerConditions } from 'vite';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // relative, so the build works at any address, including github.io/mindmapper/
  plugins: [react()],
  // the packages are used from their sources, so that a change in one shows without building it
  resolve: { conditions: ['source', ...defaultClientConditions] },
  ssr: { resolve: { conditions: ['source', ...defaultServerConditions] } },
  build: { target: 'es2022', sourcemap: true, chunkSizeWarningLimit: 500 },
  test: { include: ['tests/unit/**/*.test.ts'], setupFiles: ['tests/unit/setup.ts'] },
});
