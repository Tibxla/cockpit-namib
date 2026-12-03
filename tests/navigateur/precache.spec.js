import { expect, test } from '@playwright/test'

test('répare l’accueil redirigé et le module en texte brut avant le démarrage hors ligne', async ({ context, page }) => {
  // Cette page permet de préparer le cache précédent avant toute inscription du worker.
  await page.route('**/preparation.html', route => route.fulfill({ contentType: 'text/html', body: '' }))
  await page.goto('./preparation.html')
  await page.route('**/index.html', route => route.fulfill({
    status: 302, headers: { Location: './index.html?ancienne-redirection' },
  }))
  const oldName = 'cockpit-namib-ancienne-version'
  const initial = await page.evaluate(async (name) => {
    const cache = await caches.open(name)
    const home = await fetch('./index.html')
    const html = new DOMParser().parseFromString(await home.clone().text(), 'text/html')
    const module = html.querySelector('script[type="module"]').getAttribute('src')
    await cache.put('./index.html', home)
    const script = await fetch(module)
    await cache.put(module, new Response(await script.arrayBuffer(), { headers: { 'Content-Type': 'text/plain' } }))
    return {
      moduleUrl: new URL(module, location.href).href,
      redirected: (await cache.match('./index.html')).redirected,
      type: (await cache.match(module)).headers.get('Content-Type'),
    }
  }, oldName)
  expect(initial.redirected).toBe(true)
  expect(initial.type).toBe('text/plain')

  await page.unroute('**/index.html')
  await page.evaluate(async () => {
    await navigator.serviceWorker.register('./sw.js', { type: 'module' })
  })
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
  expect(await page.evaluate(() => caches.keys())).not.toContain(oldName)

  await page.close()
  await context.setOffline(true)
  const retour = await context.newPage()
  const [script, accueil] = await Promise.all([
    retour.waitForResponse(initial.moduleUrl),
    retour.goto('./index.html?retour#/qg'),
  ])
  expect(accueil.fromServiceWorker()).toBe(true)
  expect(script.fromServiceWorker()).toBe(true)
  await expect(retour.getByRole('heading', { name: 'QG' })).toBeVisible()
})
