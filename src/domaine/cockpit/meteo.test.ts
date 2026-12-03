import { describe, expect, it, vi } from 'vitest'
import { horlogeFixe, stockageMemoire } from '../ports'
import {
  analyserReponseMeteo, chargerMeteo, conseilDepart, construireUrlMeteo, DUREE_VALIDITE_METEO_MS,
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
  it.each([
    ['vent seul', { current: { time: seconds + 10, wind_speed_10m: 18 } }],
    ['observation antérieure', { ...payload, current: { ...payload.current, time: seconds - 900 } }],
  ])('conserve le bulletin exploitable après une régression (%s)', async (_label, partial) => {
    const deps = client()
    const first = await chargerMeteo(deps)
    const later = { ...deps, horloge: horlogeFixe(start + 10_000) }
    const expected = { meteo: first.meteo, source: 'cache', ageMs: 10_000 }
    expect(await chargerMeteo({ ...later, fetch: online(partial) })).toMatchObject(expected)
    expect(await chargerMeteo({ ...later, fetch: offline })).toMatchObject(expected)
  })
  it('retient une observation fraîche d’orage même si ses prévisions sont amputées', async () => {
    const deps = client()
    await chargerMeteo(deps)
    const later = { ...deps, horloge: horlogeFixe(start + 900_000) }
    const storm = {
      ...payload,
      current: { ...payload.current, time: seconds + 900, weather_code: 95 },
      daily: { ...payload.daily, uv_index_max: [null] },
      hourly: { ...payload.hourly, wind_gusts_10m: [] },
    }
    const fresh = await chargerMeteo({ ...later, fetch: online(storm) })
    expect(fresh.source).toBe('reseau')
    expect(fresh.meteo.actuelle?.codeMeteo).toBe(95)
    expect((await chargerMeteo({ ...later, fetch: offline })).meteo.actuelle?.codeMeteo).toBe(95)
  })
  it('garde le bulletin du camp après des actualisations le long d’une sortie', async () => {
    const deps = client()
    await chargerMeteo(deps)
    for (const [i, metres] of [780, 1_560].entries()) {
      const position = { latitude: POSITION_CAMP.latitude + metres / 111_320, longitude: POSITION_CAMP.longitude }
      const json = { ...payload, current: { ...payload.current, time: seconds + 60 * (i + 1) } }
      await chargerMeteo({ ...deps, fetch: online(json), horloge: horlogeFixe(start + 60_000 * (i + 1)), position })
    }
    const back = await chargerMeteo({ ...deps, fetch: offline, horloge: horlogeFixe(start + 600_000) })
    expect(back.source).toBe('cache')
  })
  it('remplace un cache périmé par une observation partielle datée', async () => {
    const deps = client()
    await chargerMeteo(deps)
    const later = start + 4 * 3_600_000
    const fetch = online({ current: { time: later / 1000, wind_speed_10m: 22 } })
    const { meteo, source } = await chargerMeteo({ ...deps, fetch, horloge: horlogeFixe(later) })
    expect(source).toBe('reseau')
    expect(meteo.actuelle).toMatchObject({ horodatage: later, vent: 22, temperatureAir: null, codeMeteo: null })
    expect(conseilDepart(meteo, null, horlogeFixe(later)).raisons).toContain(
      'Météo actuelle incomplète (température de l’air, hygrométrie, rafales, code météo).',
    )
  })
  it('recalcule à la décision la péremption des seules prévisions horaires', async () => {
    const deps = client()
    const time = seconds + 5 * 3600
    const fetch = online({ hourly: { time: [time], temperature_2m: [25], relative_humidity_2m: [25],
      wind_gusts_10m: [10], weather_code: [0] } })
    const fresh = await chargerMeteo({ ...deps, fetch })
    expect(conseilDepart(fresh.meteo, null, deps.horloge).prochainCreneau?.horodatage).toBe(time * 1000)
    const later = horlogeFixe(start + 4 * 3_600_000)
    const cached = await chargerMeteo({ ...deps, fetch: offline, horloge: later })
    expect(cached.perime).toBe(true)
    for (const { meteo } of [fresh, cached]) {
      expect(conseilDepart(meteo, null, later)).toMatchObject({ decision: 'reporter', prochainCreneau: null })
    }
  })
  it('retrouve le bulletin voisin après une variation GPS au camp', async () => {
    const deps = client()
    const first = await chargerMeteo(deps)
    const ailleurs = { latitude: -25.5, longitude: 15.29 }
    await chargerMeteo({ ...deps, position: ailleurs })
    const position = { ...POSITION_CAMP, latitude: -24.730001 }
    const cached = await chargerMeteo({ ...deps, position, fetch: offline })
    expect(cached).toMatchObject({ meteo: first.meteo, source: 'cache' })
    await expect(chargerMeteo({ ...deps, position: { ...position, latitude: -24.74 }, fetch: offline }))
      .rejects.toThrow('pour cette position')
  })
  it.each(['en-têtes', 'corps JSON'])('revient au cache à l’échéance en cas de blocage (%s)', async stage => {
    vi.useFakeTimers()
    try {
      const deps = { ...client(), horloge: { maintenant: () => Date.now() } }
      vi.setSystemTime(start)
      await chargerMeteo(deps)
      const initialAge = stage === 'corps JSON' ? DUREE_VALIDITE_METEO_MS : 1000
      vi.setSystemTime(start + initialAge)
      let release!: () => void
      const pending = new Promise<void>(resolve => { release = resolve })
      const fetch = async () => {
        if (stage === 'en-têtes') await pending
        return { ok: true, json: async () => {
          if (stage === 'corps JSON') await pending
          return { ...payload, current: { ...payload.current, temperature_2m: 31 } }
        } }
      }
      const result = vi.fn()
      const request = chargerMeteo({ ...deps, fetch, delaiMs: 200 }).then(result)
      await vi.advanceTimersByTimeAsync(199)
      expect(result).not.toHaveBeenCalled()
      await vi.advanceTimersByTimeAsync(1)
      expect(result).toHaveBeenCalledWith(expect.objectContaining({
        source: 'cache', ageMs: initialAge + 200, perime: stage === 'corps JSON',
      }))
      release()
      await request
      expect((await chargerMeteo({ ...deps, fetch: offline })).meteo.actuelle?.temperatureAir).toBe(29)
    } finally { vi.useRealTimers() }
  })
  it('actualise un ancien cache du camp malgré la dérive du GPS', async () => {
    const deps = client()
    deps.stockage.ecrire('cockpit/meteo/v1/-24.73/15.29', JSON.stringify({ saved: start, json: payload }))
    const position = { ...POSITION_CAMP, latitude: -24.730001 }
    expect((await chargerMeteo({ ...deps, position, fetch: offline })).meteo.actuelle?.temperatureAir).toBe(29)
    const fresh = { ...payload, current: { ...payload.current, temperature_2m: 32 } }
    await chargerMeteo({ ...deps, position, fetch: online(fresh) })
    expect((await chargerMeteo({ ...deps, fetch: offline })).meteo.actuelle?.temperatureAir).toBe(32)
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
