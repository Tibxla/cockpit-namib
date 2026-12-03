import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/cockpit-namib/',
  build: {
    target: 'es2022',
    sourcemap: false,
    manifest: 'assets-manifest.json',
  },
  test: {
    include: ['src/**/*.test.ts'],
    environment: 'node',
  },
})
