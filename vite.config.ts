import { defineConfig } from 'vitest/config'
import { publishWorker } from './scripts/precache.js'

export default defineConfig({
  base: '/cockpit-namib/',
  plugins: [{
    name: 'precache-cockpit',
    apply: 'build',
    async writeBundle({ dir }) {
      if (!dir) throw new Error('Dossier de publication introuvable.')
      await publishWorker(dir)
    },
  }],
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
