import { expect, test } from '@playwright/test'
import { intercepterMeteo } from './meteo-fictive.js'

// Météo fixe : le parcours ne dépend ni du réseau externe ni de la chaleur du jour.
test.beforeEach(async ({ context }) => { await intercepterMeteo(context) })

test('ouvre les six écrans depuis la navigation du téléphone', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { level: 1, name: 'Cockpit Namib' })).toBeVisible()
  await expect(page.getByRole('heading', { level: 2, name: 'Cockpit' })).toBeVisible()
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute('href', 'manifest.webmanifest')

  for (const [route, nom] of [
    ['checklists', 'Check-lists'], ['sortie', 'Sortie'], ['vigilance', 'Vigilance'],
    ['qg', 'QG'], ['jury', 'Espace jury'], ['cockpit', 'Cockpit'],
  ] as const) {
    const lien = page.getByRole('link', { name: nom, exact: true })
    await lien.click()
    await expect(page).toHaveURL(new RegExp('#/' + route + '$'))
    await expect(page.getByRole('heading', { level: 2, name: nom, exact: true })).toBeVisible()
    await expect(page.locator('nav a[aria-current="page"]')).toHaveText(nom)
  }
})

test('rouvre une route hors ligne après une seule visite', async ({ page, context }) => {
  await page.goto('./')
  await page.evaluate(async () => {
    await navigator.serviceWorker.ready
    if (!navigator.serviceWorker.controller) {
      await new Promise<void>((resolve) => {
        navigator.serviceWorker.addEventListener('controllerchange', () => resolve(), { once: true })
      })
    }
  })
  await page.close()
  await context.setOffline(true)
  const retour = await context.newPage()
  const reponse = await retour.goto('./#/vigilance')
  expect(reponse?.fromServiceWorker()).toBe(true)
  await expect(retour.getByRole('heading', { name: 'Vigilance' })).toBeVisible()
  await expect(retour.locator('nav a[aria-current="page"]')).toHaveCSS('min-height', '48px')
  await retour.getByRole('link', { name: 'QG' }).click()
  await expect(retour.getByRole('heading', { name: 'QG' })).toBeVisible()

  await context.setOffline(false)
  const icone = await retour.goto('./icones/namib.svg')
  expect(icone?.headers()['content-type']).toContain('image/svg+xml')
  await context.setOffline(true)
  await retour.goto('./#/sortie')
  await expect(retour.getByRole('heading', { name: 'Sortie' })).toBeVisible()
})

test('suit le thème du téléphone et accepte la bascule manuelle', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('./')
  const bascule = page.getByRole('button', { name: 'Mode nuit' })
  await expect(bascule).toHaveAttribute('aria-pressed', 'true')
  await bascule.click()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'light')
  await expect(bascule).toHaveAttribute('aria-pressed', 'false')
  await bascule.click()
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
})

test('le lien d’évitement place le focus sur le titre de la route ouverte', async ({ page }) => {
  for (const [route, nom] of [['qg', 'QG'], ['sortie', 'Sortie']] as const) {
    await page.goto('./#/' + route)
    const titre = page.getByRole('heading', { name: nom, exact: true })
    await expect(titre).toBeVisible()
    const lien = page.getByRole('link', { name: 'Aller au contenu' })
    await lien.focus()
    await lien.press('Enter')
    await expect(page).toHaveURL(new RegExp('#/' + route + '$'))
    await expect(titre).toBeFocused()
  }
})
