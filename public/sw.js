import { fichiersDuBuild, strategieRequete } from './cache.js'

const prefixe = 'cockpit-namib-'
const version = prefixe + 'v1'
const accueil = new URL('./index.html', self.registration.scope).href
const dossierRessources = new URL('./assets/', self.registration.scope).href

self.addEventListener('install', (evenement) => {
  evenement.waitUntil((async () => {
    // Le premier affichage a déjà chargé son JS et son CSS avant l’installation.
    const reponse = await fetch('./assets-manifest.json', { cache: 'reload' })
    if (!reponse.ok) throw new Error('Liste des ressources indisponible.')
    const fichiers = fichiersDuBuild(await reponse.json())
    const cache = await caches.open(version)
    await cache.addAll(['./', accueil, './manifest.webmanifest', './icones/namib.svg', ...fichiers])
    await self.skipWaiting()
  })())
})

self.addEventListener('activate', (evenement) => {
  evenement.waitUntil((async () => {
    const noms = await caches.keys()
    await Promise.all(noms.filter((nom) => nom.startsWith(prefixe) && nom !== version)
      .map((nom) => caches.delete(nom)))
    await self.clients.claim()
  })())
})

async function mettreEnCache(cache, cle, reponse) {
  if (reponse.ok && reponse.status !== 206) {
    // Un cache saturé ne doit pas empêcher la lecture d’une réponse réseau.
    await cache.put(cle, reponse.clone()).catch(() => {})
  }
}

async function naviguer(requete, cache) {
  try {
    const reponse = await fetch(requete)
    if (reponse.status >= 500) return await cache.match(accueil) ?? reponse
    await mettreEnCache(cache, accueil, reponse)
    return reponse
  } catch (erreur) {
    const page = await cache.match(accueil)
    if (page) return page
    throw erreur
  }
}

async function servirRessource(requete, cache) {
  // Les fichiers hachés sont identiques avec ou sans l’en-tête Origin du module.
  const copie = await cache.match(requete, { ignoreVary: requete.url.startsWith(dossierRessources) })
  if (copie) return copie
  const reponse = await fetch(requete)
  await mettreEnCache(cache, requete, reponse)
  return reponse
}

self.addEventListener('fetch', (evenement) => {
  const strategie = strategieRequete(evenement.request, self.location.origin)
  if (strategie === 'ignorer') return
  const servir = strategie === 'reseau' ? naviguer : servirRessource
  evenement.respondWith(caches.open(version).then((cache) => servir(evenement.request, cache)))
})
