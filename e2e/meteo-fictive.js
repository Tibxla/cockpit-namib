/**
 * Bulletin Open-Meteo fixe, daté autour de l’instant présent, pour que les
 * parcours de bout en bout ne dépendent jamais du réseau externe ni de la météo
 * réelle du Namib (une vraie canicule ouvrirait un bandeau de danger).
 */
const HEURE = 3600

/** @param {{ maintenant?: number, temperature?: number, code?: number }} [options] */
export function reponseMeteo({ maintenant = Date.now(), temperature = 26, code = 0 } = {}) {
  const secondes = Math.floor(maintenant / 1000)
  const actuel = Math.floor(secondes / 900) * 900
  const heure = Math.floor(secondes / HEURE) * HEURE
  const decalage = 2 * HEURE
  const minuitLocal = Math.floor((secondes + decalage) / 86400) * 86400 - decalage
  const heures = Array.from({ length: 26 }, (_, i) => heure + i * HEURE)
  const jours = Array.from({ length: 7 }, (_, i) => minuitLocal + i * 86400)
  const courbe = (i) => Math.round((temperature - 4 + 4 * Math.sin(i / 4)) * 10) / 10
  return {
    latitude: -24.73, longitude: 15.29, utc_offset_seconds: decalage, timezone: 'Africa/Windhoek',
    current: {
      time: actuel, temperature_2m: temperature, relative_humidity_2m: 22,
      wind_speed_10m: 12, wind_gusts_10m: 24, weather_code: code,
    },
    hourly: {
      time: heures,
      temperature_2m: heures.map((_, i) => courbe(i)),
      relative_humidity_2m: heures.map((_, i) => 18 + (i % 6)),
      wind_speed_10m: heures.map(() => 10),
      wind_gusts_10m: heures.map(() => 20),
      weather_code: heures.map(() => code),
    },
    daily: {
      time: jours,
      temperature_2m_min: jours.map((_, i) => 14 + (i % 3)),
      temperature_2m_max: jours.map((_, i) => temperature + 4 + (i % 4)),
      wind_speed_10m_max: jours.map((_, i) => 18 + 2 * i),
      weather_code: jours.map(() => code),
      uv_index_max: jours.map(() => 9),
    },
  }
}

/**
 * Intercepte Open-Meteo pour tout le contexte (onglets ouverts ensuite compris).
 * @param {import('@playwright/test').BrowserContext} contexte
 * @param {{ temperature?: number, code?: number }} [options]
 */
export async function intercepterMeteo(contexte, options = {}) {
  const appels = { nombre: 0 }
  await contexte.route('https://api.open-meteo.com/**', (route) => {
    appels.nombre++
    return route.fulfill({
      status: 200,
      headers: { 'access-control-allow-origin': '*', 'content-type': 'application/json' },
      body: JSON.stringify(reponseMeteo(options)),
    })
  })
  return appels
}
