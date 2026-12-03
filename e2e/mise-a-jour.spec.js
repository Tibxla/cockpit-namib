import { expect, test } from '@playwright/test'
import { cp, mkdir, mkdtemp, readFile, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import { build, preview } from 'vite'
import { intercepterMeteo } from './meteo-fictive.js'

test('garde la première version hors ligne si le nouveau script manque', async ({ context, page }) => {
  await intercepterMeteo(context)
  await mkdir('data/tmp', { recursive: true })
  const directory = await mkdtemp('data/tmp/mise-a-jour-')
  const options = { build: { outDir: directory }, logLevel: 'silent' }
  let server
  try {
    await cp('dist', directory, { recursive: true })
    server = await preview({ ...options, appType: 'mpa', preview: { host: '127.0.0.1', port: 0 } })
    const url = server.resolvedUrls.local[0]
    await page.goto(url)
    await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
    const script = page.locator('script[type="module"]')
    const firstScript = await script.getAttribute('src')
    const firstCaches = await page.evaluate(() => caches.keys())

    // Produire un deuxième JS haché et le rendre indisponible pendant le précache.
    await build({
      ...options,
      plugins: [{
        name: 'deuxieme-version',
        transform(code, id) {
          if (id.endsWith('/src/ui/main.ts')) return code + '\ndocument.title += " (v2)"'
        },
      }],
    })
    const manifest = JSON.parse(await readFile(join(directory, 'assets-manifest.json'), 'utf8'))
    const entry = manifest['index.html'].file
    const secondScript = new URL(entry, url).pathname
    expect(secondScript).not.toBe(firstScript)
    const scriptPath = join(directory, entry)
    await rename(scriptPath, scriptPath + '.absent')

    const state = await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      const result = new Promise((resolve) => {
        registration.addEventListener('updatefound', () => {
          const worker = registration.installing
          worker.addEventListener('statechange', () => {
            if (['redundant', 'activated'].includes(worker.state)) resolve(worker.state)
          })
        }, { once: true })
      })
      await registration.update()
      return result
    })
    expect(state).toBe('redundant')
    await page.goto(url + '?en-ligne#/qg')
    await expect(script).toHaveAttribute('src', firstScript)
    await expect(page.getByRole('heading', { name: 'QG' })).toBeVisible()
    await context.setOffline(true)
    await page.goto(url + 'index.html?retour#/sortie')
    await expect(script).toHaveAttribute('src', firstScript)
    await expect(page.getByRole('heading', { name: 'Sortie' })).toBeVisible()

    // Quand le fichier revient, le même build peut enfin prendre la main.
    await rename(scriptPath + '.absent', scriptPath)
    await context.setOffline(false)
    await page.evaluate(async () => {
      const registration = await navigator.serviceWorker.ready
      const claimed = new Promise((resolve) =>
        navigator.serviceWorker.addEventListener('controllerchange', resolve, { once: true }))
      await registration.update()
      await claimed
    })
    await context.setOffline(true)
    await page.reload()
    await expect(script).toHaveAttribute('src', secondScript)
    await expect(page).toHaveTitle('Sortie · Cockpit Namib (v2)')
    expect(await page.evaluate(() => caches.keys())).not.toContain(firstCaches[0])
  } finally {
    await server?.close()
    await rm(directory, { recursive: true, force: true })
  }
})
