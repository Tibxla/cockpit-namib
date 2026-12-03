/**
 * Fonctions de présentation pures : nombres, heures, durées et libellés en français.
 * Aucune dépendance au DOM, pour être testées sous Node par Vitest.
 * Le fuseau est facultatif : sans lui, l’heure locale du téléphone fait foi.
 */
import type { BulletinMeteo, ConseilDepart, EtatMule, Gravite } from '../domaine/cockpit'
import type { Level, ReturnOrder, Trend } from '../domaine/teleassistance'

/** Ton visuel partagé par tous les écrans : toujours doublé d’un pictogramme et d’un mot. */
export type Ton = 'danger' | 'attention' | 'info' | 'bon'

const ESPACE_FINE = /[  ]/g

export function nombre(valeur: number | null | undefined, decimales = 0): string {
  if (valeur == null || !Number.isFinite(valeur)) return '–'
  return new Intl.NumberFormat('fr-FR', { minimumFractionDigits: decimales, maximumFractionDigits: decimales })
    .format(valeur).replace(ESPACE_FINE, ' ')
}

export function avecUnite(valeur: number | null | undefined, unite: string, decimales = 0): string {
  return valeur == null || !Number.isFinite(valeur) ? '–' : nombre(valeur, decimales) + ' ' + unite
}

/** « 14 h 05 » à la française. */
export function heure(instant: number, fuseau?: string): string {
  const parts = new Intl.DateTimeFormat('fr-FR', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: fuseau })
    .formatToParts(new Date(instant))
  const h = parts.find(p => p.type === 'hour')?.value ?? '00'
  const m = parts.find(p => p.type === 'minute')?.value ?? '00'
  return `${Number(h)} h ${m}`
}

/** Durée courte et lisible : « 45 s », « 3 min », « 1 h 05 », « 2 j 4 h ». */
export function duree(ms: number): string {
  if (!Number.isFinite(ms) || ms < 0) return '–'
  const s = Math.floor(ms / 1000)
  if (s < 60) return `${s} s`
  const min = Math.floor(s / 60)
  if (min < 60) return `${min} min`
  const h = Math.floor(min / 60)
  if (h < 24) return `${h} h ${String(min % 60).padStart(2, '0')}`
  return `${Math.floor(h / 24)} j ${h % 24} h`
}

/** Ancienneté d’un fait : « à l’instant », « il y a 3 min ». */
export function anciennete(ms: number): string {
  if (!Number.isFinite(ms)) return '–'
  if (ms < 10_000) return 'à l’instant'
  return 'il y a ' + duree(ms)
}

/** Temps restant avant une échéance, arrondi à la seconde supérieure. */
export function compteARebours(ms: number): string {
  return duree(Math.max(0, Math.ceil(ms / 1000) * 1000))
}

/**
 * Libellé de la source météo : « En direct » pour un bulletin reçu du réseau pendant
 * cette session, « Cache de 14 h 05 » pour une relecture, « Périmé » au-delà de 3 h.
 */
export function sourceMeteo(bulletin: BulletinMeteo, maintenant: number, fuseau?: string): { libelle: string, ton: Ton } {
  const reference = bulletin.meteo.instantReference ?? maintenant - bulletin.ageMs
  const quand = heure(reference, fuseau)
  if (bulletin.perime) return { libelle: `Périmé (bulletin de ${quand})`, ton: 'danger' }
  if (bulletin.source === 'reseau') return { libelle: 'En direct', ton: 'bon' }
  return { libelle: `Cache de ${quand}`, ton: 'attention' }
}

export const DECISIONS: Record<ConseilDepart['decision'], { titre: string, ton: Ton }> = {
  partir: { titre: 'Partir', ton: 'bon' },
  partirAvecPrecautions: { titre: 'Partir avec précautions', ton: 'attention' },
  reporter: { titre: 'Reporter', ton: 'danger' },
}

export function gravite(g: Gravite): { libelle: string, ton: Ton } {
  return { danger: { libelle: 'Danger', ton: 'danger' as const }, attention: { libelle: 'Attention', ton: 'attention' as const }, info: { libelle: 'Info', ton: 'info' as const } }[g]
}

const POINTS = ['nord', 'nord-est', 'est', 'sud-est', 'sud', 'sud-ouest', 'ouest', 'nord-ouest']
const POINTS_COURTS = ['N', 'NE', 'E', 'SE', 'S', 'SO', 'O', 'NO']

/** Cap en degrés depuis le nord : « nord-est, 45° ». */
export function cap(degres: number | null): { libelle: string, court: string } {
  if (degres === null || !Number.isFinite(degres)) return { libelle: 'Au camp', court: '–' }
  const normal = ((degres % 360) + 360) % 360
  const index = Math.round(normal / 45) % 8
  return { libelle: `${POINTS[index]}, ${Math.round(normal) % 360}°`, court: POINTS_COURTS[index]! }
}

export function distance(metres: number): string {
  if (!Number.isFinite(metres)) return '–'
  if (metres < 1000) return `${Math.round(metres)} m`
  return avecUnite(metres / 1000, 'km', metres < 10_000 ? 1 : 0)
}

export function coordonnee(valeur: number, axe: 'lat' | 'lon'): string {
  const lettre = axe === 'lat' ? (valeur < 0 ? 'S' : 'N') : (valeur < 0 ? 'O' : 'E')
  return `${nombre(Math.abs(valeur), 4)}° ${lettre}`
}

export type IconeMeteo = 'soleil' | 'nuage' | 'brouillard' | 'pluie' | 'neige' | 'orage'

/** Codes météo de l’OMS (WMO) utilisés par Open-Meteo. */
export function codeMeteo(code: number | null): { libelle: string, icone: IconeMeteo } {
  if (code === null) return { libelle: 'Ciel inconnu', icone: 'nuage' }
  if (code === 0) return { libelle: 'Ciel clair', icone: 'soleil' }
  if (code <= 2) return { libelle: 'Peu nuageux', icone: 'soleil' }
  if (code === 3) return { libelle: 'Couvert', icone: 'nuage' }
  if (code === 45 || code === 48) return { libelle: 'Brouillard', icone: 'brouillard' }
  if (code >= 51 && code <= 57) return { libelle: 'Bruine', icone: 'pluie' }
  if (code >= 61 && code <= 67) return { libelle: 'Pluie', icone: 'pluie' }
  if (code >= 71 && code <= 77) return { libelle: 'Neige', icone: 'neige' }
  if (code >= 80 && code <= 82) return { libelle: 'Averses', icone: 'pluie' }
  if (code === 85 || code === 86) return { libelle: 'Averses de neige', icone: 'neige' }
  if (code >= 95 && code <= 99) return { libelle: 'Orage', icone: 'orage' }
  return { libelle: 'Nuageux', icone: 'nuage' }
}

const JOURS = ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.']

/** Date locale du bulletin (AAAA-MM-JJ) : « jeu. 3 ». */
export function jourCourt(date: string): string {
  const [a, m, j] = date.split('-').map(Number)
  if (!a || !m || !j) return date
  const jour = new Date(Date.UTC(a, m - 1, j)).getUTCDay()
  return `${JOURS[jour]} ${j}`
}

export function dureeSortie(heures: number): string {
  if (heures >= 24 && heures % 24 === 0) return heures === 24 ? '24 h' : `${heures / 24} jours`
  return `${nombre(heures)} h`
}

export const ETATS_MULE: Record<EtatMule, string> = {
  auCamp: 'Au camp', enRoute: 'En route vers vous', enSuivi: 'À vos côtés', enRapatriement: 'Rapatriement en cours',
}

export function niveau(level: Level): { libelle: string, ton: Ton } {
  return { bon: { libelle: 'Bonne', ton: 'bon' as const }, 'en baisse': { libelle: 'En baisse', ton: 'attention' as const }, critique: { libelle: 'Critique', ton: 'danger' as const } }[level]
}

export function tendance(trend: Trend): { libelle: string, fleche: string } {
  return {
    inconnue: { libelle: 'Tendance inconnue', fleche: '·' },
    stable: { libelle: 'Stable', fleche: '→' },
    'en hausse': { libelle: 'En hausse', fleche: '↗' },
    'en baisse': { libelle: 'En baisse', fleche: '↘' },
  }[trend]
}

/** État lisible d’un ordre de rapatriement. */
export function ordre(o: ReturnOrder, fuseau?: string): { libelle: string, ton: Ton } {
  if (o.status === 'aucun') return { libelle: 'Aucun ordre', ton: 'bon' }
  const vers = o.destination === 'camp' ? 'vers le camp' : 'vers l’hélisurface'
  const a = heure(o.at, fuseau)
  switch (o.status) {
    case 'propose': return { libelle: `Proposé à ${a} ${vers}`, ton: 'danger' }
    case 'annule': return { libelle: `Annulé à ${a}`, ton: 'info' }
    case 'confirme': return { libelle: `Confirmé à ${a} ${vers}`, ton: 'danger' }
    case 'en route': return { libelle: `Mule en route ${vers} depuis ${a}`, ton: 'danger' }
    case 'arrive': return { libelle: `Arrivé à ${a}`, ton: 'bon' }
  }
}

export function auteurOrdre(par: 'explorateur' | 'qg' | 'automatique'): string {
  return { explorateur: 'par l’explorateur', qg: 'par le QG', automatique: 'automatiquement' }[par]
}

export function pluriel(n: number, singulier: string, plurielForme = singulier + 's'): string {
  return `${nombre(n)} ${n > 1 ? plurielForme : singulier}`
}
