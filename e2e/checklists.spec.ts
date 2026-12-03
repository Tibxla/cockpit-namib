import { expect, test } from '@playwright/test'
import { intercepterMeteo } from './meteo-fictive.js'

test.use({ serviceWorkers: 'block' })
test.beforeEach(async ({ context }) => { await intercepterMeteo(context) })

test('cocher les tâches d’un protocole fait monter l’avancement, gardé après rechargement', async ({ page }) => {
  await page.goto('./#/checklists')
  const carte = page.locator('[data-cle="protocole-bilan-matin"]')
  await expect(carte).toContainText('0/3')
  await carte.click()
  await expect(page.getByRole('heading', { name: 'Bilan de santé du matin' })).toBeVisible()
  await page.getByText('Relever le pouls au repos', { exact: true }).click()
  await expect(page.getByTestId('avancement')).toHaveText('1/3')
  await expect(page.getByRole('checkbox', { name: /Relever le pouls/ })).toBeChecked()
  // L’action principale coche la tâche suivante.
  await page.getByRole('button', { name: 'Cocher : Consigner les symptômes au réveil' }).click()
  await expect(page.getByTestId('avancement')).toHaveText('2/3')
  await expect(page.getByRole('progressbar', { name: 'Avancement de Bilan de santé du matin' })).toHaveAttribute('aria-valuenow', '67')

  await page.reload()
  await expect(page.locator('[data-cle="protocole-bilan-matin"]')).toContainText('2/3')
  await page.locator('[data-cle="protocole-bilan-matin"]').click()
  await expect(page.getByRole('checkbox', { name: /Consigner les symptômes/ })).toBeChecked()
  await expect(page.getByRole('checkbox', { name: /Noter la durée du sommeil/ })).not.toBeChecked()
})

test('la radio de démonstration bloque le départ jusqu’à ce que le paquetage soit corrigé', async ({ page }) => {
  await page.goto('./#/sortie')
  const valider = page.getByRole('button', { name: 'Valider le départ' })
  const verdict = page.locator('.verdict')
  await expect(verdict).toContainText('Paquetage incomplet')
  await expect(valider).toBeDisabled()
  await expect(page.locator('#action-raison')).toContainText('Radio')
  await expect(page.locator('.manques')).toContainText('Radio : prendre le câble compatible.')

  await page.getByRole('button', { name: 'Câble compatible : Radio' }).click()
  await expect(verdict).toContainText('Paquetage prêt')
  await expect(page.locator('.manques')).toContainText('Radio : prévoir une recharge en sortie.')
  await expect(valider).toBeEnabled()
  await valider.click()
  await expect(verdict).toContainText('Départ validé')

  // Une sortie plus longue redemande de vérifier le paquetage.
  await page.getByRole('button', { name: '24 h' }).click()
  await expect(verdict).toContainText('Paquetage incomplet')
})
