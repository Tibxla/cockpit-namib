import type { Horloge, Stockage } from '../ports'
import { POSITION_CAMP, type Position } from './navigation'
import { creerReleve, type Releve } from './releves'

export interface Conditions {
  horodatage: number
  temperatureAir: number | null
  hygrometrie: number | null
  vent: number | null
  rafales: number | null
  codeMeteo: number | null
}

export interface PrevisionJour {
  date: string
  temperatureMin: number | null
  temperatureMax: number | null
  ventMax: number | null
  codeMeteo: number | null
  indiceUvMax: number | null
}

export interface Meteo {
  actuelle: Conditions | null
  horaire: Conditions[]
  journaliere: PrevisionJour[]
  fuseau: string | null
}

export const DUREE_VALIDITE_METEO_MS = 3 * 3_600_000
const fields = ['temperature_2m', 'relative_humidity_2m', 'wind_speed_10m', 'wind_gusts_10m', 'weather_code']
const dailyFields = ['temperature_2m_min', 'temperature_2m_max', 'wind_speed_10m_max', 'weather_code', 'uv_index_max']

export function construireUrlMeteo(position: Position = POSITION_CAMP): string {
  const query = new URLSearchParams({
    latitude: String(position.latitude), longitude: String(position.longitude),
    current: fields.join(','), hourly: fields.join(','), daily: dailyFields.join(','), forecast_days: '7',
    forecast_hours: '25', timezone: 'auto', timeformat: 'unixtime', wind_speed_unit: 'kmh',
  })
  return 'https://api.open-meteo.com/v1/forecast?' + query
}

type Fields = Record<string, unknown>
function object(value: unknown): Fields {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? value as Fields : {}
}

function number(value: unknown): number | null {
  return typeof value === 'number' && Number.isFinite(value) ? value : null
}

// L’API accepte aussi le format ISO local. L’offset fourni évite le fuseau du téléphone.
function timestamp(value: unknown, offset: number): number | null {
  if (typeof value === 'number') return number(new Date(value * 1000).getTime())
  if (typeof value !== 'string') return null
  if (/^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}(:\d{2})?)?$/.test(value)) {
    const local = value.length === 10 ? value + 'T00:00' : value
    return number(Date.parse(local + 'Z') - offset * 1000)
  }
  return /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? number(Date.parse(value)) : null
}

function conditions(row: Fields, horodatage: number): Conditions {
  return {
    horodatage, temperatureAir: number(row.temperature_2m), hygrometrie: number(row.relative_humidity_2m),
    vent: number(row.wind_speed_10m), rafales: number(row.wind_gusts_10m), codeMeteo: number(row.weather_code),
  }
}

function rows(section: unknown, keys: string[], offset: number): { row: Fields, time: number }[] {
  const columns = object(section)
  if (!Array.isArray(columns.time)) return []
  return columns.time.flatMap((value, index) => {
    const time = timestamp(value, offset)
    if (time === null) return []
    const row: Fields = {}
    for (const key of keys) {
      const column = columns[key]
      if (Array.isArray(column) && number(column[index]) !== null) row[key] = column[index]
    }
    return Object.keys(row).length ? [{ row, time }] : []
  }).sort((a, b) => a.time - b.time)
}

export function analyserReponseMeteo(json: unknown): Meteo {
  const root = object(json)
  const rawOffset = number(root.utc_offset_seconds) ?? 0
  const offset = Math.abs(rawOffset) <= 24 * 3600 ? rawOffset : 0
  const current = object(root.current)
  const time = timestamp(current.time, offset)
  const actuelle = time !== null && fields.some(key => number(current[key]) !== null)
    ? conditions(current, time) : null
  const horaire = rows(root.hourly, fields, offset)
    .filter(hour => time === null || hour.time >= time)
    .slice(0, 25).map(hour => conditions(hour.row, hour.time))
  const journaliere = rows(root.daily, dailyFields, offset).flatMap(({ row, time }) => {
    const localDate = new Date(time + offset * 1000)
    if (!Number.isFinite(localDate.getTime())) return []
    return [{
      date: localDate.toISOString().slice(0, 10),
      temperatureMin: number(row.temperature_2m_min), temperatureMax: number(row.temperature_2m_max),
      ventMax: number(row.wind_speed_10m_max), codeMeteo: number(row.weather_code), indiceUvMax: number(row.uv_index_max),
    }]
  }).slice(0, 7)
  return { actuelle, horaire, journaliere, fuseau: typeof root.timezone === 'string' ? root.timezone : null }
}

export function relevesMeteo(meteo: Meteo): Releve[] {
  const current = meteo.actuelle
  if (!current) return []
  return (['temperatureAir', 'hygrometrie', 'vent', 'rafales'] as const).flatMap(grandeur => {
    const value = current[grandeur]
    return value === null ? [] : [creerReleve(grandeur, value, current.horodatage, 'reel')]
  })
}

export interface ClientMeteo {
  fetch: (url: string) => Promise<{ ok: boolean, json(): Promise<unknown> }>
  stockage: Stockage
  horloge: Horloge
  position?: Position
}

export interface BulletinMeteo {
  meteo: Meteo
  source: 'reseau' | 'cache'
  ageMs: number
  perime: boolean
}

function bulletin(json: unknown, source: BulletinMeteo['source'], saved: number, now: number): BulletinMeteo {
  const meteo = analyserReponseMeteo(json)
  if (!meteo.actuelle && !meteo.horaire.length && !meteo.journaliere.length) {
    throw new Error('Bulletin météo vide.')
  }
  const ageMs = Math.max(0, now - Math.min(saved, meteo.actuelle?.horodatage ?? saved))
  return { meteo, source, ageMs, perime: ageMs > DUREE_VALIDITE_METEO_MS }
}

export async function chargerMeteo({ fetch, stockage, horloge, position = POSITION_CAMP }: ClientMeteo): Promise<BulletinMeteo> {
  const url = construireUrlMeteo(position)
  const key = 'cockpit/meteo/v1/' + position.latitude + '/' + position.longitude
  const started = horloge.maintenant()
  try {
    const response = await fetch(url)
    if (!response.ok) throw new Error('Service météo indisponible.')
    const json: unknown = await response.json()
    const result = bulletin(json, 'reseau', started, horloge.maintenant())
    // Deux requêtes peuvent se terminer dans l’ordre inverse.
    let previous: number | null = null
    try { previous = number(object(JSON.parse(stockage.lire(key) ?? 'null')).saved) } catch { /* Cache illisible. */ }
    if (previous === null || previous <= started) {
      try { stockage.ecrire(key, JSON.stringify({ saved: started, json })) } catch { /* Stockage plein ou inaccessible. */ }
    }
    return result
  } catch {
    try {
      const cache = object(JSON.parse(stockage.lire(key) ?? 'null'))
      const saved = number(cache.saved)
      if (saved !== null) return bulletin(cache.json, 'cache', saved, horloge.maintenant())
    } catch { /* Même issue si le stockage est illisible ou le bulletin corrompu. */ }
    throw new Error('Météo indisponible. Aucun bulletin en cache pour cette position.')
  }
}
