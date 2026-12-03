import { execFileSync, spawnSync } from 'node:child_process'
import { mkdir, writeFile } from 'node:fs/promises'
import { chromium, devices, expect } from '@playwright/test'
import { preview } from 'vite'
import { intercepterMeteo } from '../e2e/meteo-fictive.js'

const instant = new Date('2026-12-03T08:00:00Z')
const screen = { width: 390, height: 844 }
const imageMagick = ['magick', 'convert'].find(command =>
  spawnSync(command, ['-version'], { encoding: 'utf8' }).stdout?.includes('ImageMagick'))
const port = Number(process.env.PORT_CAPTURES ?? 4347)
if (!Number.isInteger(port) || port < 0 || port > 65535) throw new Error('Port de captures invalide.')

async function newPhone(browser, baseURL) {
  const context = await browser.newContext({
    ...devices['Pixel 7'], screen, viewport: screen, deviceScaleFactor: 2,
    locale: 'fr-FR', timezoneId: 'Africa/Windhoek', colorScheme: 'light', serviceWorkers: 'block', baseURL,
  })
  context.setDefaultTimeout(10_000)
  await context.clock.setFixedTime(instant)
  await intercepterMeteo(context, { maintenant: instant.getTime() })
  return context
}

async function capture(page, name) {
  const path = `docs/captures/${name}.png`
  const screenshot = await page.screenshot({ fullPage: false, animations: 'disabled' })
  const png = imageMagick
    ? execFileSync(imageMagick, ['png:-', '+dither', '-colors', '256', '-strip', 'PNG8:-'], { input: screenshot })
    : screenshot
  await writeFile(path, png)
  console.log(`${path} (${(png.length / 1024).toFixed(1)} Kio)`)
}

async function takeScreenshots(browser, baseURL) {
  const context = await newPhone(browser, baseURL)
  const page = await context.newPage()
  await page.goto('./#/cockpit')
  await expect(page.locator('#decision-titre')).toHaveText('Partir')
  await expect(page.getByText('En direct')).toBeVisible()
  await page.getByRole('button', { name: 'Activer le son' }).click()
  await capture(page, 'cockpit')

  await page.getByRole('table', { name: 'Prévision sur 7 jours' }).evaluate(el => el.scrollIntoView())
  await capture(page, 'meteo')

  await page.getByRole('button', { name: 'Mode nuit' }).click()
  await page.evaluate(() => window.scrollTo(0, 0))
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await capture(page, 'nuit')

  await page.getByRole('button', { name: 'Mode nuit' }).click()
  await page.getByRole('button', { name: 'Serpent' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('Gardez vos distances.')
  await capture(page, 'alerte-serpent')
  await context.close()

  // Ce téléphone commence une mission vierge pour que le QG ne reçoive que la baisse d’éveil.
  const mission = await newPhone(browser, baseURL)
  const explorer = await mission.newPage()
  await explorer.goto('./#/checklists')
  await explorer.getByRole('button', { name: /^Bilan de santé du matin/ }).click()
  await explorer.getByText('Relever le pouls au repos', { exact: true }).click()
  await expect(explorer.getByTestId('avancement')).toHaveText('1/3')
  await capture(explorer, 'checklists')

  await explorer.goto('./#/sortie')
  await expect(explorer.locator('.verdict')).toContainText('Paquetage incomplet')
  await expect(explorer.locator('#action-raison')).toContainText('Radio')
  // Le verdict reste collé en haut au-dessus des quantités et des motifs de blocage.
  await explorer.getByRole('region', { name: 'Vérification' }).evaluate(el => {
    window.scrollBy(0, el.getBoundingClientRect().top - document.querySelector('.verdict-collant').offsetHeight - 8)
  })
  await capture(explorer, 'sortie')

  await explorer.goto('./#/jury')
  await expect(explorer.getByRole('heading', { name: 'Le tour en une minute' })).toBeVisible()
  await explorer.getByRole('heading', { name: 'Espace jury', exact: true }).evaluate(el => el.scrollIntoView())
  await capture(explorer, 'jury')

  await explorer.goto('./#/vigilance')
  await explorer.getByRole('button', { name: 'Me tester maintenant' }).click()
  await explorer.clock.setFixedTime(new Date(instant.getTime() + 700))
  await explorer.getByRole('button', { name: 'Je suis là' }).click()
  await expect(explorer.getByTestId('score')).toHaveText('100')
  await explorer.getByRole('button', { name: 'Me tester maintenant' }).click()
  await capture(explorer, 'vigilance')
  await explorer.getByRole('button', { name: 'Je suis là' }).click()

  const headquarters = await mission.newPage()
  await headquarters.goto('./#/qg')
  await expect(headquarters.getByTestId('score-qg')).toHaveText('100')
  await mission.clock.setFixedTime(new Date(instant.getTime() + 180_000))
  await explorer.getByRole('button', { name: 'Simuler une baisse de vigilance' }).click()
  await expect(headquarters.getByRole('region', { name: 'Alertes reçues' })).toContainText('Vigilance critique.')
  await expect(headquarters.getByRole('region', { name: 'Dernier état reçu' })).toContainText('Critique')
  await headquarters.getByRole('region', { name: 'Dernier état reçu' }).evaluate(el => el.scrollIntoView())
  await capture(headquarters, 'qg')
}

execFileSync('npm', ['run', 'build'], { stdio: 'inherit' })
await mkdir('docs/captures', { recursive: true })
const server = await preview({ preview: { host: '127.0.0.1', port } })
try {
  const browser = await chromium.launch()
  try {
    await takeScreenshots(browser, server.resolvedUrls.local[0])
  } finally {
    await browser.close()
  }
} finally {
  await server.close()
}
