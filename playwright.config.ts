import { defineConfig, devices } from '@playwright/test'

// Les types de Node ne sont pas installés : seule la variable d’environnement est décrite.
declare const process: { env: Record<string, string | undefined> }

// Port réglable pour faire tourner deux séries de parcours en parallèle sur la même machine.
const port = Number(process.env.PORT_E2E ?? 4317)
const baseURL = `http://localhost:${port}/cockpit-namib/`

export default defineConfig({
  projects: [{ testDir: 'e2e' }, { testDir: 'tests/navigateur' }],
  outputDir: 'test-results/',
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/', open: 'never' }]],
  use: { ...devices['Pixel 7'], browserName: 'chromium', baseURL },
  webServer: {
    command: `npm run build && npx vite preview --port ${port} --strictPort`,
    url: baseURL,
    reuseExistingServer: false,
  },
})
