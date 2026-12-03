import './styles.css'
import { ecrans, lireRoute } from './routeur'

const navigation = document.querySelector<HTMLElement>('.navigation')!
const titre = document.querySelector<HTMLHeadingElement>('#titre')!
const description = document.querySelector<HTMLParagraphElement>('#description')!
const boutonTheme = document.querySelector<HTMLButtonElement>('#theme')!
const preferenceNuit = window.matchMedia('(prefers-color-scheme: dark)')

for (const [route, ecran] of Object.entries(ecrans)) {
  const lien = document.createElement('a')
  lien.href = '#/' + route
  lien.textContent = ecran.titre
  navigation.append(lien)
}

function afficherEcran() {
  const route = lireRoute(window.location.hash)
  const ecran = ecrans[route]
  titre.textContent = ecran.titre
  description.textContent = ecran.description
  document.title = ecran.titre + ' · Cockpit Namib'
  for (const lien of navigation.querySelectorAll('a')) {
    if (lien.hash === '#/' + route) lien.setAttribute('aria-current', 'page')
    else lien.removeAttribute('aria-current')
  }
}

function actualiserTheme() {
  const theme = document.documentElement.dataset.theme
  const nuit = theme ? theme === 'dark' : preferenceNuit.matches
  boutonTheme.setAttribute('aria-pressed', String(nuit))
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', nuit ? '#191d1b' : '#f6f1e7')
}

boutonTheme.addEventListener('click', () => {
  const nuit = boutonTheme.getAttribute('aria-pressed') === 'true'
  document.documentElement.dataset.theme = nuit ? 'light' : 'dark'
  actualiserTheme()
})
preferenceNuit.addEventListener('change', actualiserTheme)
actualiserTheme()

window.addEventListener('hashchange', () => {
  afficherEcran()
  titre.focus()
})
afficherEcran()

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  navigator.serviceWorker.register(new URL('sw.js', document.baseURI), { type: 'module', updateViaCache: 'none' })
    .then((registration) => {
      if (registration.active) return registration.update()
    })
    .catch((erreur: unknown) => console.warn('Installation hors ligne indisponible.', erreur))
}
