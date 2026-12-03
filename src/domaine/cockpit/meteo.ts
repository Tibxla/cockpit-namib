import type { Horloge, Stockage } from '../ports'
import { POSITION_CAMP, retourAuCamp, type Position } from './navigation'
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
  /** Plus ancien instant entre la requête et l’observation disponible. */
  instantReference?: number
  actuelle: Conditions | null
  horaire: Conditions[]
  journaliere: PrevisionJour[]
  fuseau: string | null
}

export const DUREE_VALIDITE_METEO_MS = 3 * 3_600_000
export function meteoPerimee(meteo: Meteo, maintenant: number): boolean {
  const reference = meteo.instantReference ?? meteo.actuelle?.horodatage
  return reference == null || maintenant - reference > DUREE_VALIDITE_METEO_MS
}

/** Tolérance autour du point de prévision, en mètres. */
export const RAYON_CACHE_METEO_M = 1_000
const cacheKey = 'cockpit/meteo/v2'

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

function utcOffset(root: Fields): number {
  const offset = number(root.utc_offset_seconds) ?? 0
  return Math.abs(offset) <= 24 * 3600 ? offset : 0
}

export function analyserReponseMeteo(json: unknown, debutRequete?: number): Meteo {
  const root = object(json)
  const offset = utcOffset(root)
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
  const instantReference = debutRequete === undefined ? actuelle?.horodatage : Math.min(debutRequete, actuelle?.horodatage ?? debutRequete)
  return { instantReference, actuelle, horaire, journaliere, fuseau: typeof root.timezone === 'string' ? root.timezone : null }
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
  fetch: (url: string, options?: { signal: AbortSignal }) => Promise<{ ok: boolean, json(): Promise<unknown> }>
  stockage: Stockage
  horloge: Horloge
  position?: Position
  delaiMs?: number
}

export interface BulletinMeteo {
  meteo: Meteo
  source: 'reseau' | 'cache'
  ageMs: number
  perime: boolean
}

function bulletin(json: unknown, source: BulletinMeteo['source'], saved: number, now: number): BulletinMeteo {
  const meteo = analyserReponseMeteo(json, saved)
  if (!meteo.actuelle && !meteo.horaire.length && !meteo.journaliere.length) {
    throw new Error('Bulletin météo vide.')
  }
  const ageMs = Math.max(0, now - (meteo.instantReference ?? saved))
  return { meteo, source, ageMs, perime: meteoPerimee(meteo, now) }
}

interface CacheEntry {
  position: Position
  saved: number
  json: unknown
}

function readStored(stockage: Stockage, key: string): unknown {
  try {
    return JSON.parse(stockage.lire(key) ?? 'null')
  } catch { return null }
}

function cacheEntry(raw: unknown, point = object(raw).position): CacheEntry[] {
  const { latitude, longitude } = object(point)
  const { saved, json } = object(raw)
  if (typeof latitude !== 'number' || !Number.isFinite(latitude)
    || typeof longitude !== 'number' || !Number.isFinite(longitude)
    || typeof saved !== 'number' || !Number.isFinite(saved)) return []
  return [{ position: { latitude, longitude }, saved, json }]
}

function nearbyCache(entries: CacheEntry[], position: Position, now: number) {
  let best: { entry: CacheEntry, bulletin: BulletinMeteo, distance: number } | null = null
  for (const entry of entries) {
    const distance = retourAuCamp(position, entry.position).distanceMetres
    if (distance > RAYON_CACHE_METEO_M) continue
    try {
      const cached = bulletin(entry.json, 'cache', entry.saved, now)
      if (!best || (best.bulletin.perime && !cached.perime)
        || (best.bulletin.perime === cached.perime && distance < best.distance)) {
        best = { entry, bulletin: cached, distance }
      }
    } catch { /* Poursuivre la recherche si ce bulletin est illisible. */ }
  }
  return best
}

function readCache(stockage: Stockage, position: Position, now: number) {
  const stored = readStored(stockage, cacheKey)
  const entries = Array.isArray(stored) ? stored.flatMap(raw => cacheEntry(raw)) : []
  const cached = nearbyCache(entries, position, now)
  if (cached) return { entries, cached }

  // Les clés v1 sont retrouvables au point exact et autour du camp connu.
  const legacyPoints = [position]
  if (retourAuCamp(position).distanceMetres <= RAYON_CACHE_METEO_M) legacyPoints.push(POSITION_CAMP)
  for (const point of legacyPoints) {
    const key = 'cockpit/meteo/v1/' + point.latitude + '/' + point.longitude
    const legacy = cacheEntry(readStored(stockage, key), point)
    const cached = nearbyCache(legacy, position, now)
    if (cached) return { entries, cached }
  }
  return { entries, cached: null }
}

function covers<T extends Conditions | PrevisionJour>(previous: T, next?: T | null): boolean {
  return !!next && (Object.keys(previous) as (keyof T)[]).every(key => previous[key] === null || next[key] !== null)
}

// Une actualisation ne remplace le bulletin valide que si son observation courante
// est au moins aussi récente et aussi complète. Les prévisions ne bloquent jamais :
// une prévision incomplète ne doit pas masquer une observation fraîche (orage).
function preservesCoverage(previous: Meteo, next: Meteo): boolean {
  if (!previous.actuelle) return true
  return !!next.actuelle && next.actuelle.horodatage >= previous.actuelle.horodatage
    && covers(previous.actuelle, next.actuelle)
}

async function fetchBulletin(fetch: ClientMeteo['fetch'], url: string, delay: number): Promise<unknown> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      controller.abort()
      reject(new Error('Délai météo dépassé.'))
    }, delay)
  })
  try {
    const load = async () => {
      const response = await fetch(url, { signal: controller.signal })
      if (!response.ok) throw new Error('Service météo indisponible.')
      return response.json()
    }
    return await Promise.race([load(), timeout])
  } finally {
    clearTimeout(timer)
  }
}

const POINTS_CACHE_MAX = 6

export async function chargerMeteo({ fetch, stockage, horloge, position = POSITION_CAMP, delaiMs = 5_000 }: ClientMeteo): Promise<BulletinMeteo> {
  const url = construireUrlMeteo(position)
  const started = horloge.maintenant()
  try {
    const json = await fetchBulletin(fetch, url, delaiMs)
    const now = horloge.maintenant()
    const result = bulletin(json, 'reseau', started, now)
    const { entries, cached: previous } = readCache(stockage, position, now)
    if (previous && (previous.entry.saved > started || (!previous.bulletin.perime
      && !preservesCoverage(previous.bulletin.meteo, result.meteo)))) return previous.bulletin
    // Chaque lieu visité garde son entrée : une actualisation voisine ne déplace pas
    // le bulletin du camp. Seuls les points les plus récents sont conservés.
    const samePoint = (entry: { position: Position }) =>
      entry.position.latitude === position.latitude && entry.position.longitude === position.longitude
    const updated = [...entries.filter(entry => !samePoint(entry)), { position, saved: started, json }]
      .slice(-POINTS_CACHE_MAX)
    try {
      stockage.ecrire(cacheKey, JSON.stringify(updated))
    } catch { /* Stockage plein ou inaccessible. */ }
    return result
  } catch {
    const { cached: previous } = readCache(stockage, position, horloge.maintenant())
    if (previous) return previous.bulletin
    throw new Error('Météo indisponible. Aucun bulletin en cache pour cette position.')
  }
}
