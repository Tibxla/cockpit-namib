import { describe, expect, it, vi } from 'vitest'
import { horlogeFixe, stockageMemoire } from '../ports'
import {
  analyserReponseMeteo, chargerMeteo, construireUrlMeteo, DUREE_VALIDITE_METEO_MS,
  POSITION_CAMP, relevesMeteo, type ClientMeteo,
} from './index'

const start = Date.UTC(2026, 11, 3, 12)
const seconds = start / 1000
const payload = {
  timezone: 'Africa/Windhoek', utc_offset_seconds: 7200,
  current: { time: seconds, temperature_2m: 29, relative_humidity_2m: 16, wind_speed_10m: 0, wind_gusts_10m: 9, weather_code: 0 },
  hourly: { time: [seconds - 3600, seconds + 3600, seconds + 7200], temperature_2m: [31, 28, 27], wind_gusts_10m: [20, null, 11] },
  daily: { time: [Date.UTC(2026, 11, 2, 22) / 1000], temperature_2m_min: [19], temperature_2m_max: [39],
    wind_speed_10m_max: [35], weather_code: [2], uv_index_max: [11] },
}
const online = (json: unknown) => vi.fn(async () => ({ ok: true, json: async () => json }))
const offline = vi.fn(async () => { throw new Error('Hors ligne') })
function client(): ClientMeteo {
  return { horloge: horlogeFixe(start), stockage: stockageMemoire(), fetch: online(payload) }
}

describe('Bulletin Open-Meteo', () => {
  it('demande au camp les champs, unités et horizons nécessaires', () => {
    const url = new URL(construireUrlMeteo())
    expect(url.origin + url.pathname).toBe('https://api.open-meteo.com/v1/forecast')
    const query = url.searchParams
    expect(Number(query.get('latitude'))).toBe(POSITION_CAMP.latitude)
    expect(Number(query.get('longitude'))).toBe(POSITION_CAMP.longitude)
    expect(query.get('forecast_days')).toBe('7')
    expect(query.get('timezone')).toBe('auto')
    expect(query.get('timeformat')).toBe('unixtime')
    expect(query.get('wind_speed_unit')).toBe('kmh')
    for (const section of ['current', 'hourly']) {
      expect(query.get(section)?.split(',').sort()).toEqual(Object.keys(payload.current).filter(k => k !== 'time').sort())
    }
    expect(query.get('daily')?.split(',').sort()).toEqual(Object.keys(payload.daily).filter(k => k !== 'time').sort())
  })
  it('accepte une autre position, y compris sur l’équateur', () => {
    const query = new URL(construireUrlMeteo({ latitude: 0, longitude: -10 })).searchParams
    expect([query.get('latitude'), query.get('longitude')]).toEqual(['0', '-10'])
  })
  it('date les relevés réels, conserve le vent nul et attribue les unités', () => {
    const readings = relevesMeteo(analyserReponseMeteo(payload))
    expect(readings.map(r => [r.valeur, r.unite])).toEqual([[29, '°C'], [16, '%'], [0, 'km/h'], [9, 'km/h']])
    expect(readings.every(r => r.horodatage === start && r.source === 'reel')).toBe(true)
  })
  it('écarte les heures passées et conserve les trous à leur indice', () => {
    const { horaire } = analyserReponseMeteo(payload)
    expect(horaire.map(h => [h.horodatage, h.temperatureAir, h.rafales])).toEqual([
      [start + 3_600_000, 28, null], [start + 7_200_000, 27, 11],
    ])
  })
  it('restitue le jour local au passage de minuit et les cinq grandeurs quotidiennes', () => {
    expect(analyserReponseMeteo(payload).journaliere).toEqual([{
      date: '2026-12-03', temperatureMin: 19, temperatureMax: 39, ventMax: 35, codeMeteo: 2, indiceUvMax: 11,
    }])
  })
  it('comprend aussi les heures ISO locales sans dépendre du téléphone', () => {
    const data = { ...payload, current: { ...payload.current, time: '2026-12-03T14:00' }, daily: { ...payload.daily, time: ['2026-12-03'] } }
    expect(analyserReponseMeteo(data)).toEqual(analyserReponseMeteo(payload))
  })
  it('ignore les sections illisibles et conserve une journée partielle', () => {
    const meteo = analyserReponseMeteo({ current: 'erreur', hourly: { time: 'hier' },
      daily: { time: ['invalide', '2026-12-03'], temperature_2m_max: [40, 35] } })
    expect(meteo.actuelle).toBeNull()
    expect(meteo.horaire).toEqual([])
    expect(meteo.journaliere).toHaveLength(1)
    expect(meteo.journaliere[0]).toMatchObject({ temperatureMin: null, temperatureMax: 35 })
    expect(relevesMeteo(meteo)).toEqual([])
  })
  it('n’invente aucun relevé à partir d’une chaîne ou d’un champ absent', () => {
    const meteo = analyserReponseMeteo({ current: { time: seconds, temperature_2m: '35', wind_speed_10m: 0 } })
    expect(meteo.actuelle?.temperatureAir).toBeNull()
    expect(relevesMeteo(meteo).map(r => r.grandeur)).toEqual(['vent'])
  })
})

describe('Réseau et cache par position', () => {
  it('lit le réseau en priorité et conserve le dernier succès', async () => {
    const deps = client()
    expect(await chargerMeteo(deps)).toMatchObject({ source: 'reseau', ageMs: 0, perime: false })
    const fresh = { ...payload, current: { ...payload.current, temperature_2m: 30 } }
    await chargerMeteo({ ...deps, fetch: online(fresh) })
    const cached = await chargerMeteo({ ...deps, fetch: offline })
    expect(cached.source).toBe('cache')
    expect(cached.meteo.actuelle?.temperatureAir).toBe(30)
  })
  it.each([[0, false], [1, true]] as const)('périme strictement après trois heures (écart %i ms)', async (extra, expected) => {
    const deps = client()
    await chargerMeteo(deps)
    const ageMs = DUREE_VALIDITE_METEO_MS + extra
    const cached = await chargerMeteo({ ...deps, fetch: offline, horloge: horlogeFixe(start + ageMs) })
    expect(cached).toMatchObject({ perime: expected, ageMs })
  })
  it('signale une observation déjà ancienne reçue du réseau', async () => {
    const deps = { ...client(), horloge: horlogeFixe(start + 4 * 3_600_000) }
    expect(await chargerMeteo(deps)).toMatchObject({ source: 'reseau', perime: true, ageMs: 14_400_000 })
  })
  it.each([
    ['HTTP 503', async () => ({ ok: false, json: async () => payload })],
    ['JSON invalide', async () => ({ ok: true, json: async () => JSON.parse('!') })],
    ['bulletin vide', online({ current: { time: seconds }, error: true })],
  ] as const)('préserve le cache sur %s', async (_label, fetch) => {
    const deps = client()
    await chargerMeteo(deps)
    expect((await chargerMeteo({ ...deps, fetch })).source).toBe('cache')
    expect((await chargerMeteo({ ...deps, fetch: offline })).meteo.actuelle?.temperatureAir).toBe(29)
  })
  it('ne mélange pas deux positions hors ligne', async () => {
    const deps = client()
    await chargerMeteo(deps)
    await expect(chargerMeteo({ ...deps, fetch: offline, position: { latitude: 1, longitude: 2 } })).rejects.toThrow('pour cette position')
  })
  it('signale un cache corrompu', async () => {
    const deps = client()
    deps.stockage.lire = () => '{'
    await expect(chargerMeteo({ ...deps, fetch: offline })).rejects.toThrow('Météo indisponible')
  })
  it('rend le bulletin reçu même si le stockage est plein', async () => {
    const deps = client()
    deps.stockage.ecrire = () => { throw new Error('Quota') }
    expect((await chargerMeteo(deps)).source).toBe('reseau')
  })
  it('ne remplace pas un succès récent par une ancienne requête plus lente', async () => {
    const deps = client()
    let release!: () => void
    const pending = new Promise<void>(resolve => { release = resolve })
    const slow = chargerMeteo({ ...deps, fetch: async url => { await pending; return deps.fetch(url) } })
    await chargerMeteo({ ...deps, horloge: horlogeFixe(start + 1000), fetch: online({ ...payload,
      current: { ...payload.current, temperature_2m: 32 } }) })
    release()
    await slow
    expect((await chargerMeteo({ ...deps, fetch: offline })).meteo.actuelle?.temperatureAir).toBe(32)
  })
})
