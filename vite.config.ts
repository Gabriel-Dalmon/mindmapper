import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './', // relative, so the build works at any address, including github.io/mindmapper/
  build: { target: 'es2022', sourcemap: true, chunkSizeWarningLimit: 300 },
  test: { include: ['tests/unit/**/*.test.ts'], setupFiles: ['tests/unit/setup.ts'] },
});
