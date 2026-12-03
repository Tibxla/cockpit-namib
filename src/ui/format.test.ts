import { describe, expect, it } from 'vitest'
import type { BulletinMeteo } from '../domaine/cockpit'
import {
  anciennete, avecUnite, cap, codeMeteo, compteARebours, coordonnee, distance, duree, dureeSortie, heure, jourCourt,
  niveau, nombre, ordre, pluriel, sourceMeteo, tendance,
} from './format'

const H = 3_600_000
const midi = Date.UTC(2026, 11, 3, 12, 5)

function bulletin(partiel: Partial<BulletinMeteo>, reference = midi): BulletinMeteo {
  return { meteo: { instantReference: reference, actuelle: null, horaire: [], journaliere: [], fuseau: null }, source: 'reseau', ageMs: 0, perime: false, ...partiel }
}

describe('Nombres et unités', () => {
  it('écrit les décimales avec une virgule', () => expect(nombre(37.25, 1)).toBe('37,3'))
  it('sépare les milliers par une espace insécable', () => expect(nombre(12500)).toBe('12 500'))
  it('affiche un tiret pour une valeur absente', () => {
    expect(nombre(null)).toBe('–')
    expect(avecUnite(Number.NaN, '°C')).toBe('–')
  })
  it('colle l’unité par une espace insécable', () => expect(avecUnite(38, '°C')).toBe('38 °C'))
  it('accorde au pluriel', () => {
    expect(pluriel(1, 'manque')).toBe('1 manque')
    expect(pluriel(3, 'manque')).toBe('3 manques')
  })
})

describe('Heures et durées', () => {
  it('écrit l’heure à la française', () => expect(heure(midi, 'UTC')).toBe('12 h 05'))
  it('respecte le fuseau du camp', () => expect(heure(midi, 'Africa/Windhoek')).toBe('14 h 05'))
  it.each([
    [45_000, '45 s'], [3 * 60_000, '3 min'], [65 * 60_000, '1 h 05'], [52 * H, '2 j 4 h'],
  ])('résume %d ms', (ms, attendu) => expect(duree(ms)).toBe(attendu))
  it('dit « à l’instant » pour moins de dix secondes', () => expect(anciennete(4000)).toBe('à l’instant'))
  it('dit « il y a » au-delà', () => expect(anciennete(180_000)).toBe('il y a 3 min'))
  it('arrondit le compte à rebours à la seconde supérieure', () => expect(compteARebours(14_200)).toBe('15 s'))
  it('ne descend pas sous zéro', () => expect(compteARebours(-500)).toBe('0 s'))
})

describe('Source de la météo', () => {
  it('annonce un bulletin frais du réseau « en direct »', () => {
    expect(sourceMeteo(bulletin({ ageMs: 5 * 60_000 }), midi, 'UTC')).toEqual({ libelle: 'En direct', ton: 'bon' })
  })
  it('date un bulletin relu dans le cache', () => {
    expect(sourceMeteo(bulletin({ source: 'cache', ageMs: H }), midi + H, 'UTC').libelle).toBe('Cache de 12 h 05')
  })
  it('signale un bulletin périmé en danger', () => {
    const s = sourceMeteo(bulletin({ source: 'cache', ageMs: 4 * H, perime: true }), midi + 4 * H, 'UTC')
    expect(s.ton).toBe('danger')
    expect(s.libelle).toMatch(/^Périmé/)
  })
})

describe('Navigation et météo', () => {
  it.each([[0, 'N'], [44, 'NE'], [180, 'S'], [271, 'O'], [359, 'N']])('donne le point cardinal de %d°', (deg, court) => {
    expect(cap(deg).court).toBe(court)
  })
  it('écrit le cap en toutes lettres', () => expect(cap(45).libelle).toBe('nord-est, 45°'))
  it('indique l’arrivée au camp sans cap', () => expect(cap(null).libelle).toBe('Au camp'))
  it('passe en kilomètres au-delà de 1 000 m', () => {
    expect(distance(850)).toBe('850 m')
    expect(distance(1240)).toBe('1,2 km')
  })
  it('écrit les coordonnées avec l’hémisphère', () => expect(coordonnee(-24.73, 'lat')).toBe('24,7300° S'))
  it.each([[0, 'Ciel clair'], [3, 'Couvert'], [63, 'Pluie'], [96, 'Orage'], [null, 'Ciel inconnu']])('nomme le code %s', (code, libelle) => {
    expect(codeMeteo(code).libelle).toBe(libelle)
  })
  it('abrège le jour de la prévision', () => expect(jourCourt('2026-12-03')).toBe('jeu. 3'))
  it('écrit les longues sorties en jours', () => {
    expect(dureeSortie(8)).toBe('8 h')
    expect(dureeSortie(96)).toBe('4 jours')
  })
})

describe('Libellés de la télé-assistance', () => {
  it('traduit le niveau et son ton', () => expect(niveau('critique')).toEqual({ libelle: 'Critique', ton: 'danger' }))
  it('donne une flèche à la tendance', () => expect(tendance('en baisse').fleche).toBe('↘'))
  it('décrit un ordre en route', () => {
    const o = ordre({ status: 'en route', destination: 'camp', reason: 'Absence de réponse.', proposedAt: midi, at: midi, confirmedBy: 'qg' }, 'UTC')
    expect(o).toEqual({ libelle: 'Mule en route vers le camp depuis 12 h 05', ton: 'danger' })
  })
  it('n’alarme pas sans ordre', () => expect(ordre({ status: 'aucun' }).ton).toBe('bon'))
})
