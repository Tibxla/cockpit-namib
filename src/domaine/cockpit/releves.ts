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
