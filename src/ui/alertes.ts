/**
 * Alertes vibrantes et sonores, communes à tous les écrans : bip généré par
 * WebAudio (aucun fichier son), vibration au motif fourni par le domaine,
 * annonces aria-live et superposition plein écran qui retient le focus.
 */
import type { Alerte } from '../domaine/cockpit'
import { h, type Enfant } from './dom'
import { gravite } from './format'
import { stockage, vibrer } from './navigateur'

export type TypeBip = 'danger' | 'attention' | 'sollicitation'
export type EtatSon = 'actif' | 'inactif' | 'indisponible'

const CLE_SON = 'namib.son.v1'

export function creerSon() {
  const Constructeur = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
  let contexte: AudioContext | null = null
  const abonnes = new Set<(etat: EtatSon) => void>()

  function etat(): EtatSon {
    if (!Constructeur) return 'indisponible'
    return contexte?.state === 'running' ? 'actif' : 'inactif'
  }
  const notifier = () => { for (const rappel of abonnes) rappel(etat()) }

  async function activer(): Promise<void> {
    if (!Constructeur) return
    try {
      contexte ??= new Constructeur()
      contexte.onstatechange = notifier
      await contexte.resume()
      stockage.ecrire(CLE_SON, 'actif')
    } catch { /* Le navigateur refuse encore le son. */ }
    notifier()
  }

  // Les navigateurs exigent une interaction avant de jouer un son : si l’explorateur
  // l’a déjà activé, le premier toucher de la session le réveille sans bouton.
  if (Constructeur && stockage.lire(CLE_SON) === 'actif') {
    const reveiller = () => {
      void activer()
      window.removeEventListener('pointerdown', reveiller, true)
      window.removeEventListener('keydown', reveiller, true)
    }
    window.addEventListener('pointerdown', reveiller, true)
    window.addEventListener('keydown', reveiller, true)
  }

  function bip(type: TypeBip): void {
    if (!contexte || contexte.state !== 'running') return
    const sequence = { danger: [880, 660, 880], attention: [660, 660], sollicitation: [990] }[type]
    const debut = contexte.currentTime + 0.02
    sequence.forEach((frequence, i) => {
      const oscillateur = contexte!.createOscillator()
      const volume = contexte!.createGain()
      const t = debut + i * 0.22
      oscillateur.type = type === 'danger' ? 'square' : 'sine'
      oscillateur.frequency.value = frequence
      volume.gain.setValueAtTime(0.0001, t)
      volume.gain.exponentialRampToValueAtTime(0.25, t + 0.02)
      volume.gain.exponentialRampToValueAtTime(0.0001, t + 0.17)
      oscillateur.connect(volume).connect(contexte!.destination)
      oscillateur.start(t)
      oscillateur.stop(t + 0.2)
    })
  }

  return {
    etat, activer, bip,
    abonner(rappel: (etat: EtatSon) => void) {
      abonnes.add(rappel)
      return () => { abonnes.delete(rappel) }
    },
  }
}

export type Son = ReturnType<typeof creerSon>

/** Annonce aux lecteurs d’écran : polie par défaut, immédiate pour un danger. */
export function annoncer(texte: string, urgent = false): void {
  const region = document.getElementById(urgent ? 'annonce-urgente' : 'annonce-polie')
  if (!region) return
  region.textContent = ''
  // Un léger différé garantit que le même texte est relu s’il se répète.
  setTimeout(() => { region.textContent = texte }, 50)
}

/** Fait vibrer, sonner et annonce une nouvelle alerte danger ou attention. */
export function signalerAlerte(alerte: Alerte, son: Son): void {
  if (alerte.vibrer) vibrer(alerte.motifVibrationMs)
  if (alerte.sonner) son.bip(alerte.gravite === 'danger' ? 'danger' : 'attention')
  annoncer(`${gravite(alerte.gravite).libelle} : ${alerte.titre}. ${alerte.consigne}`, alerte.gravite === 'danger')
}

export interface ContenuSuperposition {
  /** Identifie le contenu : le focus n’est déplacé que si elle change. */
  cle: string
  /** Signature des données affichées : le contenu est reconstruit si elle change. */
  signature: string
  ton: 'danger' | 'attention' | 'info'
  construire: () => Enfant
}

/**
 * Superposition plein écran (bandeau de danger, rapatriement). Tant qu’elle est
 * ouverte, le reste de l’application est inerte et le focus va à son premier bouton.
 */
export function creerSuperposition(racine: HTMLElement, application: readonly HTMLElement[]) {
  let cle: string | null = null
  let signature: string | null = null
  let retour: HTMLElement | null = null
  return function afficher(contenu: ContenuSuperposition | null): void {
    if (!contenu) {
      if (cle === null) return
      cle = signature = null
      racine.replaceChildren()
      racine.hidden = true
      for (const element of application) element.inert = false
      if (retour?.isConnected) retour.focus()
      retour = null
      return
    }
    if (contenu.cle === cle && contenu.signature === signature) return
    const nouvelle = contenu.cle !== cle
    if (cle === null) retour = document.activeElement instanceof HTMLElement ? document.activeElement : null
    cle = contenu.cle
    signature = contenu.signature
    const actif = document.activeElement
    const cleFocus = !nouvelle && actif && racine.contains(actif) ? actif.getAttribute('data-cle') : null
    racine.replaceChildren(h('div', {
      class: 'superposition ton-' + contenu.ton, role: 'alertdialog', 'aria-modal': 'true', 'aria-labelledby': 'superposition-titre',
    }, contenu.construire()))
    racine.hidden = false
    for (const element of application) element.inert = true
    const cible = (cleFocus ? racine.querySelector<HTMLElement>(`[data-cle="${CSS.escape(cleFocus)}"]`) : null)
      ?? (nouvelle ? racine.querySelector<HTMLElement>('button') : null)
    cible?.focus()
  }
}
