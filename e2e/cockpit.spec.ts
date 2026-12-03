import { expect, test } from '@playwright/test'
import { intercepterMeteo } from './meteo-fictive.js'

// Le service worker est couvert par ossature.spec.ts ; ici, seule l’interface compte.
test.use({ serviceWorkers: 'block' })

test('le cockpit affiche la météo réelle, la décision de départ et les capteurs simulés', async ({ page, context }) => {
  const appels = await intercepterMeteo(context)
  await page.goto('./#/cockpit')
  const meteo = page.locator('section', { has: page.getByRole('heading', { name: 'Météo du camp' }) })
  await expect(meteo.getByText('En direct')).toBeVisible()
  await expect(meteo.locator('.meteo-temperature')).toContainText('26')
  await expect(meteo.getByRole('table')).toContainText('Prévision sur 7 jours')
  await expect(page.locator('#decision-titre')).toHaveText('Partir')
  await expect(page.getByText('Prochain créneau favorable')).toBeVisible()
  await expect(page.locator('.simule').first()).toHaveText('Simulé')
  await expect(page.getByRole('heading', { name: 'Physiologie' })).toBeVisible()
  await expect(page.getByRole('button', { name: 'Actualiser' })).toBeVisible()
  // Une seule requête Open-Meteo, même après une actualisation immédiate.
  await page.getByRole('button', { name: 'Actualiser' }).click()
  await expect(page.locator('#annonce-polie')).toContainText('prochaine requête')
  expect(appels.nombre).toBe(1)
})

test('le scénario serpent déclenche une alerte danger vibrante qu’on acquitte', async ({ page, context }) => {
  await intercepterMeteo(context)
  await page.goto('./#/cockpit')
  await expect(page.locator('#decision-titre')).toHaveText('Partir')
  await page.evaluate(() => {
    const trace: number[][] = []
    Object.assign(window, { vibrations: trace })
    navigator.vibrate = ((motif: number | number[]) => { trace.push([motif].flat()); return true }) as Navigator['vibrate']
  })
  await page.getByRole('button', { name: 'Activer le son' }).click()
  await expect(page.getByRole('button', { name: 'Activer le son' })).toBeHidden()

  await page.getByRole('button', { name: 'Serpent' }).click()
  const bandeau = page.getByRole('alertdialog')
  await expect(bandeau).toContainText(/Serpent à \d+ m de la sentinelle/)
  await expect(bandeau).toContainText('Gardez vos distances.')
  await expect(page.locator('nav a[href="#/cockpit"]')).toHaveAttribute('data-pastille', '1')
  await expect(page.locator('nav a[href="#/cockpit"]')).toHaveText('Cockpit')
  expect(await page.evaluate(() => (window as unknown as { vibrations: number[][] }).vibrations)).toContainEqual([300, 120, 300])
  await expect(page.locator('#decision-titre')).toHaveText('Reporter')

  await bandeau.getByRole('button', { name: 'Acquitter l’alerte' }).click()
  await expect(bandeau).toBeHidden()
  await expect(page.locator('nav a[href="#/cockpit"]')).not.toHaveAttribute('data-pastille')
  await expect(page.locator('.alerte.ton-danger')).toContainText('acquittée')
  await expect(page.getByRole('button', { name: 'Actualiser' })).toBeVisible()
})

test('un premier échec du réseau n’empêche pas d’actualiser la météo', async ({ page, context }) => {
  let refus = true
  let appels = 0
  await context.route('https://api.open-meteo.com/**', async (route) => {
    appels++
    if (refus) return route.abort()
    const { reponseMeteo } = await import('./meteo-fictive.js')
    return route.fulfill({ status: 200, headers: { 'access-control-allow-origin': '*' }, contentType: 'application/json', body: JSON.stringify(reponseMeteo()) })
  })
  await page.clock.install()
  await page.goto('./#/cockpit')
  await expect(page.getByText(/Météo indisponible/)).toBeVisible()
  refus = false
  await page.clock.fastForward('01:05')
  await page.getByRole('button', { name: 'Actualiser' }).click()
  await expect(page.getByText('En direct')).toBeVisible()
  expect(appels).toBe(2)
})

test('le serpent attend son acquittement même après rechargement', async ({ page, context }) => {
  await intercepterMeteo(context)
  await page.goto('./#/cockpit')
  await page.getByRole('button', { name: 'Serpent' }).click()
  const danger = page.getByRole('alertdialog')
  await expect(danger).toContainText('Serpent')
  await page.reload()
  await expect(danger).toContainText('Serpent')
  await expect(page.locator('nav a[href="#/cockpit"]')).toHaveAttribute('data-pastille', '1')
  await danger.getByRole('button', { name: 'Acquitter l’alerte' }).click()
  await page.reload()
  await expect(page.getByRole('button', { name: 'Actualiser' })).toBeVisible()
  await expect(danger).toBeHidden()
  await expect(page.locator('nav a[href="#/cockpit"]')).not.toHaveAttribute('data-pastille')
})

test('une alerte météo toujours active reste acquittée après rechargement', async ({ page, context }) => {
  await intercepterMeteo(context, { code: 95 })
  await page.goto('./#/cockpit')
  const danger = page.getByRole('alertdialog')
  await expect(danger).toContainText('Orage')
  await danger.getByRole('button', { name: 'Acquitter l’alerte' }).click()
  await page.reload()
  const alertes = page.getByRole('region', { name: 'Alertes actives' })
  await expect(alertes).toContainText('Orage')
  await expect(alertes).toContainText('acquittée')
  await expect(danger).toBeHidden()
})
