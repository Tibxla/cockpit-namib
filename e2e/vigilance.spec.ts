import { expect, test } from '@playwright/test'
import { intercepterMeteo } from './meteo-fictive.js'

test.use({ serviceWorkers: 'block' })
test.beforeEach(async ({ context }) => { await intercepterMeteo(context) })

test('une baisse de vigilance remonte au QG et déclenche le rapatriement', async ({ page, context }) => {
  await page.goto('./#/vigilance')
  const score = page.getByTestId('score')
  await expect(score).toHaveText('60')
  // Sans contrôle récent, le domaine plafonne le score à 60. Un contrôle immédiat le rétablit.
  await expect(page.getByText(/Prochain contrôle automatique/)).toBeVisible()
  await page.getByRole('button', { name: 'Me tester maintenant' }).click()
  await page.getByRole('button', { name: 'Je suis là' }).click()
  await expect(score).toHaveText('100')
  await expect(page.locator('.score .pastille')).toHaveText('Bonne')

  const qg = await context.newPage()
  await qg.goto('./#/qg')
  await expect(qg.getByTestId('score-qg')).toHaveText('100')
  await expect(qg.getByText('Dernier message')).toBeVisible()

  await page.getByRole('button', { name: 'Simuler une baisse de vigilance' }).click()
  await expect(page.locator('.score .pastille')).toHaveText('Critique')
  expect(Number(await score.textContent())).toBeLessThan(45)

  const urgence = page.getByRole('alertdialog')
  await expect(urgence).toContainText('Rapatriement proposé')
  await expect(urgence.getByRole('button', { name: 'Je vais bien' })).toBeVisible()

  await expect(qg.getByTestId('score-qg')).toHaveText(await score.textContent() ?? '')
  await expect(qg.locator('.alertes')).toContainText('Vigilance critique.')
  await expect(qg.locator('.alertes')).toContainText('Rapatriement proposé : absence de réponse.')
  await expect(qg.locator('nav a[href="#/qg"]')).toHaveAttribute('data-pastille', /\d/)

  await qg.getByRole('button', { name: /^Accuser réception/ }).click()
  await expect(qg.locator('.alertes')).not.toContainText('Rapatriement proposé')
  const ordonner = qg.getByRole('button', { name: 'Ordonner le rapatriement' })
  await ordonner.click()
  await qg.getByRole('button', { name: 'Confirmer l’ordre de rapatriement' }).click()

  await expect(page.locator('#bandeau-rapatriement')).toContainText('Mule en route vers le camp')
  await expect(urgence).toContainText('Rapatriement en cours')
  await expect(qg.getByText(/Mule en route vers le camp/).first()).toBeVisible()
})

test('« Je vais bien » annule le rapatriement proposé', async ({ page }) => {
  await page.goto('./#/vigilance')
  await page.getByRole('button', { name: 'Simuler une baisse de vigilance' }).click()
  const urgence = page.getByRole('alertdialog')
  await expect(urgence).toContainText('Rapatriement proposé')
  await urgence.getByRole('button', { name: 'Je vais bien' }).click()
  await expect(urgence).toBeHidden()
  await expect(page.getByText(/Annulé à/)).toBeVisible()
})

test('sans réponse, la mule part seule deux minutes après la proposition', async ({ page }) => {
  await page.clock.install()
  await page.goto('./#/vigilance')
  await page.getByRole('button', { name: 'Simuler une baisse de vigilance' }).click()
  const urgence = page.getByRole('alertdialog')
  await expect(urgence).toContainText('Départ automatique dans 2\u00a0min')
  await page.clock.fastForward('02:05')
  await expect(page.locator('#bandeau-rapatriement')).toContainText('Mule en route vers le camp')
  await expect(page.getByText('Confirmé automatiquement.')).toBeVisible()
})
