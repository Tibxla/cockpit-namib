const units = {
  temperatureAir: '°C', temperatureSol: '°C', hygrometrie: '%',
  vent: 'km/h', rafales: 'km/h', frequenceCardiaque: 'bpm',
  temperatureCorporelle: '°C', hydratation: '%', chargeBatterie: '%',
} as const

export type Grandeur = keyof typeof units
export type SourceReleve = 'reel' | 'simule'
export interface Releve<G extends Grandeur = Grandeur> {
  grandeur: G
  valeur: number
  unite: typeof units[G]
  horodatage: number
  source: SourceReleve
}

export function creerReleve<G extends Grandeur>(
  grandeur: G, valeur: number, horodatage: number, source: SourceReleve,
): Releve<G> {
  return { grandeur, valeur, unite: units[grandeur], horodatage, source }
}

export interface Physiologie {
  frequenceCardiaque: Releve<'frequenceCardiaque'>
  temperatureCorporelle: Releve<'temperatureCorporelle'>
  /** Jauge de réserve simulée de 0 à 100. */
  hydratation: Releve<'hydratation'>
  pas: number
}

export const DUREE_VALIDITE_PHYSIO_MS = 15 * 60_000

/** Valeurs utilisables à cet instant. À date égale, le relevé explicite est prioritaire. */
export function valeursPhysio(horodatage: number, physio?: Physiologie | null, capteurs?: Physiologie) {
  function latest(field: Exclude<keyof Physiologie, 'pas'>): number | null {
    let best: Releve | undefined
    for (const reading of [physio?.[field], capteurs?.[field]]) {
      if (!reading || !Number.isFinite(reading.valeur)) continue
      const age = horodatage - reading.horodatage
      if (age >= 0 && age <= DUREE_VALIDITE_PHYSIO_MS && (!best || reading.horodatage > best.horodatage)) best = reading
    }
    return best?.valeur ?? null
  }
  return {
    temperatureCorporelle: latest('temperatureCorporelle'),
    frequenceCardiaque: latest('frequenceCardiaque'),
    hydratation: latest('hydratation'),
  }
}
