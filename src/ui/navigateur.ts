/**
 * Adaptation des API du navigateur aux ports du domaine. C’est le seul fichier qui
 * touche à localStorage, Date.now, BroadcastChannel, fetch, vibrate, aux verrous
 * et à l’accéléromètre ; les écrans et les services passent par lui.
 */
import { stockageMemoire, type Horloge, type Stockage } from '../domaine/ports'
import type { ClientMeteo } from '../domaine/cockpit'
import type { Channel, Message } from '../domaine/teleassistance'

export const horloge: Horloge = { maintenant: () => Date.now() }

/** localStorage, ou une mémoire de secours si le navigateur le refuse. Les lectures ne lèvent jamais. */
export function stockageLocal(): Stockage {
  let local: globalThis.Storage
  try {
    local = window.localStorage
    local.getItem('namib.essai')
  } catch {
    return stockageMemoire()
  }
  return {
    lire(cle) {
      try { return local.getItem(cle) } catch { return null }
    },
    ecrire(cle, valeur) { local.setItem(cle, valeur) },
    supprimer(cle) {
      try { local.removeItem(cle) } catch { /* Rien à supprimer. */ }
    },
  }
}

export const stockage = stockageLocal()

export function lireJson<T>(cle: string): T | null {
  try {
    const brut = stockage.lire(cle)
    return brut === null ? null : JSON.parse(brut) as T
  } catch {
    return null
  }
}

export function ecrireJson(cle: string, valeur: unknown): void {
  try { stockage.ecrire(cle, JSON.stringify(valeur)) } catch { /* Stockage plein : l’état reste en mémoire. */ }
}

/**
 * Canal entre onglets de la même origine. BroadcastChannel s’il existe, sinon
 * une clé de localStorage et l’évènement storage des autres onglets.
 */
export function ouvrirCanal(nom: string): Channel & { fermer(): void } {
  if (typeof BroadcastChannel === 'function') {
    const canal = new BroadcastChannel(nom)
    return {
      postMessage: (message: Message) => canal.postMessage(message),
      addEventListener: (type, rappel) => canal.addEventListener(type, rappel as (e: MessageEvent) => void),
      removeEventListener: (type, rappel) => canal.removeEventListener(type, rappel as (e: MessageEvent) => void),
      fermer: () => canal.close(),
    }
  }
  const cle = 'namib.canal.' + nom
  const rappels = new Map<(e: { data: unknown }) => void, (e: StorageEvent) => void>()
  return {
    postMessage(message) {
      ecrireJson(cle, { message, nonce: Math.random() })
    },
    addEventListener(_type, rappel) {
      const surStockage = (e: StorageEvent) => {
        if (e.key !== cle || e.newValue === null) return
        try { rappel({ data: (JSON.parse(e.newValue) as { message: unknown }).message }) } catch { /* Valeur illisible. */ }
      }
      rappels.set(rappel, surStockage)
      window.addEventListener('storage', surStockage)
    },
    removeEventListener(_type, rappel) {
      const surStockage = rappels.get(rappel)
      if (surStockage) window.removeEventListener('storage', surStockage)
      rappels.delete(rappel)
    },
    fermer() {
      for (const surStockage of rappels.values()) window.removeEventListener('storage', surStockage)
      rappels.clear()
    },
  }
}

/** Le vrai fetch, enveloppé pour garder son contexte d’appel. */
export const fetchMeteo: ClientMeteo['fetch'] = (url, options) => fetch(url, options)

/** fetch qui échoue tout de suite : chargerMeteo rend alors le bulletin en cache, sans réseau. */
export const fetchHorsLigne: ClientMeteo['fetch'] = () => Promise.reject(new Error('Lecture du cache seulement.'))

export function vibrer(motif: number[]): void {
  if (!motif.length || typeof navigator.vibrate !== 'function') return
  try { navigator.vibrate(motif) } catch { /* Vibreur refusé. */ }
}

export function telecharger(nom: string, contenu: string, type = 'application/json'): void {
  const url = URL.createObjectURL(new Blob([contenu], { type }))
  const lien = document.createElement('a')
  lien.href = url
  lien.download = nom
  document.body.append(lien)
  lien.click()
  lien.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

/**
 * Un seul onglet tient le rôle d’explorateur (il émet vers le QG). Les autres
 * attendent que le verrou se libère. Sans API de verrous, l’onglet le prend aussitôt.
 */
export function prendreRoleExplorateur(rappel: () => void): void {
  const verrous = (navigator as Navigator & { locks?: LockManager }).locks
  if (!verrous) { rappel(); return }
  verrous.request('cockpit-namib-explorateur', () => new Promise<void>(() => rappel()))
    .catch(() => rappel())
}

export type StatutMouvement = 'recherche' | 'autorisation' | 'actif' | 'absent' | 'refuse'

interface DeviceMotionAvecPermission {
  requestPermission?: () => Promise<'granted' | 'denied'>
}

/**
 * Écoute l’accéléromètre (devicemotion). Sans évènement après 3 s, le capteur est
 * déclaré absent et ignoré. Sur iOS, une autorisation explicite est demandée.
 */
export function ecouterMouvement(
  surEchantillon: (instant: number, magnitude: number) => void,
  surStatut: (statut: StatutMouvement) => void,
): { autoriser(): Promise<void>, arreter(): void } {
  let minuterie: ReturnType<typeof setTimeout> | undefined
  let actif = false
  let dernier = 0
  const surMouvement = (e: DeviceMotionEvent) => {
    const a = e.accelerationIncludingGravity ?? e.acceleration
    if (!a || a.x === null || a.y === null || a.z === null) return
    const maintenant = Date.now()
    if (!actif) { actif = true; surStatut('actif') }
    if (maintenant - dernier < 100) return
    dernier = maintenant
    surEchantillon(maintenant, Math.hypot(a.x, a.y, a.z))
  }
  const constructeur = (window as unknown as { DeviceMotionEvent?: DeviceMotionAvecPermission }).DeviceMotionEvent
  const permission = typeof constructeur?.requestPermission === 'function'
  function brancher(apresAutorisation = false) {
    window.removeEventListener('devicemotion', surMouvement)
    window.addEventListener('devicemotion', surMouvement)
    clearTimeout(minuterie)
    // Silence après 3 s : capteur absent, ou accord à demander d’un toucher (iOS).
    minuterie = setTimeout(() => {
      if (!actif) surStatut(permission && !apresAutorisation ? 'autorisation' : 'absent')
    }, 3000)
  }
  if (!constructeur) surStatut('absent')
  else { surStatut('recherche'); brancher() }
  return {
    async autoriser() {
      try {
        const reponse = await constructeur?.requestPermission?.()
        if (reponse === 'granted') { surStatut('recherche'); brancher(true) } else surStatut('refuse')
      } catch { surStatut('refuse') }
    },
    arreter() {
      clearTimeout(minuterie)
      window.removeEventListener('devicemotion', surMouvement)
    },
  }
}
