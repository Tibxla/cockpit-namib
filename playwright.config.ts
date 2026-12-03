import { defineConfig, devices } from '@playwright/test'

const baseURL = 'http://localhost:4317/cockpit-namib/'

export default defineConfig({
  testDir: 'e2e',
  outputDir: 'test-results/',
  reporter: [['list'], ['html', { outputFolder: 'playwright-report/', open: 'never' }]],
  use: { ...devices['Pixel 7'], browserName: 'chromium', baseURL },
  webServer: {
    command: 'npm run build && npx vite preview --port 4317 --strictPort',
    url: baseURL,
    reuseExistingServer: false,
  },
})
