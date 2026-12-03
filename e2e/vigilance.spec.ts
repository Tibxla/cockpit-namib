import { expect, test } from '@playwright/test'
import type { Message } from '../src/domaine/teleassistance'
import { compactJournal } from '../src/domaine/teleassistance/journal'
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

test('un ordre du QG attend la réouverture du cockpit puis fait partir la mule', async ({ context, page: qg }) => {
  const cockpit = await context.newPage()
  await cockpit.goto('./#/vigilance')
  await qg.goto('./#/qg')
  await expect(qg.getByTestId('score-qg')).toBeVisible()
  await cockpit.close()
  await qg.getByRole('button', { name: 'Ordonner le rapatriement' }).click()
  await qg.getByRole('button', { name: 'Confirmer l’ordre de rapatriement' }).click()
  await expect(qg.locator('#action-raison')).toContainText('En attente de réception')
  const retour = await context.newPage()
  await retour.goto('./#/vigilance')
  await expect(retour.locator('#bandeau-rapatriement')).toContainText('Mule en route')
  await expect(qg.getByRole('region', { name: 'Ordre de rapatriement' })).toContainText('Mule en route')
})

test('le cockpit en attente reprend la dernière proposition à la libération du rôle', async ({ context, page }) => {
  await page.goto('./#/vigilance')
  await expect(page.getByTestId('score')).toBeVisible()
  const relais = await context.newPage()
  await relais.goto('./#/vigilance')
  await expect(relais.getByText(/attend le rôle/)).toBeVisible()
  await page.getByRole('button', { name: 'Simuler une baisse de vigilance' }).click()
  await expect(page.getByRole('alertdialog')).toContainText('Rapatriement proposé')
  const score = await page.getByTestId('score').textContent()
  await page.close()
  await expect(relais.getByRole('alertdialog')).toContainText('Rapatriement proposé')
  await expect(relais.getByTestId('score')).toHaveText(score!)
})

test('après l’arrivée et un rechargement, deux nouveaux contrôles manqués proposent un nouveau retour', async ({ page }) => {
  await page.clock.install()
  await page.goto('./#/vigilance')
  const simuler = page.getByRole('button', { name: 'Simuler une baisse de vigilance' })
  await simuler.click()
  await page.clock.fastForward('02:05')
  const urgence = page.getByRole('alertdialog')
  await expect(urgence).toContainText('Rapatriement en cours')
  await urgence.getByRole('button', { name: 'Acquitter l’alerte' }).click()
  await page.clock.runFor(25_000)
  await expect(page.getByText(/Arrivé à/)).toBeVisible()
  await page.reload()
  await expect(page.getByText(/Arrivé à/)).toBeVisible()
  await simuler.click()
  await expect(urgence).toContainText('Rapatriement proposé')
})

test('le QG annonce le danger une seule fois et garde le focus sur le journal', async ({ context, page }) => {
  await page.goto('./#/cockpit')
  const qg = await context.newPage()
  await qg.goto('./#/qg')
  const journal = qg.getByRole('heading', { name: 'Journal des messages' })
  await journal.evaluate(titre => { titre.tabIndex = -1; titre.focus() })
  await qg.clock.install()
  const annonces = qg.locator('[aria-live="assertive"]')
  await qg.evaluate(() => {
    const textes: string[] = []
    Object.assign(window, { annoncesDanger: textes })
    const observer = new MutationObserver(mutations => {
      for (const mutation of mutations) {
        for (const ajout of mutation.addedNodes) {
          if (ajout.textContent?.includes('Serpent')) textes.push(ajout.textContent)
        }
      }
    })
    for (const region of document.querySelectorAll('[aria-live="assertive"]')) {
      observer.observe(region, { subtree: true, childList: true })
    }
  })
  await page.getByRole('button', { name: 'Serpent' }).click()
  await qg.clock.fastForward('00:05')
  await expect(annonces.filter({ hasText: 'Serpent' })).toHaveCount(1)
  await qg.clock.fastForward('00:10')
  await expect(journal).toBeFocused()
  expect(await qg.evaluate(() => (window as unknown as { annoncesDanger: string[] }).annoncesDanger)).toHaveLength(1)
})

test('le QG peut acquitter un serpent après 64 messages plus récents', async ({ page }) => {
  const debut = Date.now() - 60_000
  const messages: Message[] = [{ id: 'explorateur-1', sequence: 1, from: 'explorateur', at: debut,
    payload: { type: 'alerte', text: 'Serpent à la sentinelle' } }]
  for (let sequence = 2; sequence <= 65; sequence++) {
    messages.push({ id: 'qg-' + sequence, sequence, from: 'qg', at: debut + sequence,
      payload: { type: 'accuse', messageId: 'bilan-' + sequence } })
  }
  await page.goto('./#/qg')
  await page.evaluate(({ debut, archive }) => {
    localStorage.setItem('namib.qg.debut', String(debut))
    localStorage.setItem('namib.teleassistance.v1.qg', JSON.stringify(archive))
  }, { debut, archive: compactJournal(messages) })
  await page.reload()
  const alertes = page.getByRole('region', { name: 'Alertes reçues' })
  await expect(alertes).toContainText('Serpent à la sentinelle')
  await page.getByRole('button', { name: 'Accuser réception (1)' }).click()
  await expect(alertes).toContainText('Aucune alerte.')
  await page.reload()
  await expect(alertes).toContainText('Aucune alerte.')
})
