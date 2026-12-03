export interface Sortie {
  readonly dureeHeures: number
  readonly difficulte: 'facile' | 'moyenne' | 'difficile'
  readonly mode: 'à pied' | 'avec la mule'
  readonly temperatureMax?: number
}

type Categorie = 'eau' | 'vivres' | 'communication' | 'sécurité' | 'technique' | 'énergie'
type Gravite = 'bloquant' | 'conseillé'

const SUPPLIES = {
  eau: ['Eau potable', 'eau', 'L'],
  rations: ['Rations de marche', 'vivres', 'portion'],
  radio: ['Radio', 'communication', 'pièce'],
  satellite: ['Téléphone satellite', 'communication', 'pièce'],
  balise: ['Balise de détresse', 'sécurité', 'pièce'],
  secours: ['Trousse de secours', 'sécurité', 'pièce'],
  couverture: ['Couverture de survie', 'sécurité', 'pièce'],
  gps: ['GPS', 'technique', 'pièce'],
  frontale: ['Lampe frontale', 'sécurité', 'pièce'],
  pochette: ['Pochette isolante pour batteries', 'énergie', 'pièce'],
  batterie: ['Batterie externe', 'énergie', 'pièce'],
} as const satisfies Record<string, readonly [string, Categorie, string]>

export type ArticleId = keyof typeof SUPPLIES

export interface ArticleRequis {
  readonly id: ArticleId
  readonly libelle: string
  readonly categorie: Categorie
  readonly quantite: number
  readonly unite: string
  readonly porteur: 'explorateur' | 'mule'
  readonly gravite: Gravite
}

export interface StockArticle {
  readonly quantite: number
  readonly chargePourcent?: number
  readonly autonomiePleineHeures?: number
  readonly cableCompatible?: boolean
}

export type Inventaire = Readonly<Partial<Record<ArticleId, StockArticle>>>

export interface Manque {
  readonly articleId: ArticleId
  readonly motif: 'absent' | 'quantité' | 'autonomie' | 'connectique'
  readonly gravite: Gravite
  readonly message: string
}

export interface VerificationPaquetage {
  readonly pret: boolean
  readonly manques: readonly Manque[]
}

// Hypothèses de la flotte de démonstration : autonomie pleine en heures et puissance
// moyenne en watts. La balise, à batterie scellée, ne se recharge pas en sortie.
const DEVICES = [
  { id: 'radio', hours: 12, watts: 4 },
  { id: 'satellite', hours: 16, watts: 3 },
  { id: 'gps', hours: 18, watts: 2 },
  { id: 'frontale', hours: 12, watts: 2 },
] as const
const BEACON_HOURS = 48

// Une batterie de référence délivre 10 W pendant 4 h, avec 80 % de rendement de transfert.
const BANK_WATTS = 10
const BANK_HOURS = 4
const EFFICIENCY = 0.8
const nominalBankWh = BANK_WATTS * BANK_HOURS * EFFICIENCY

function requiredHours(trip: Sortie): number {
  return trip.dureeHeures + Math.max(1, trip.dureeHeures * 0.25)
}

function article(id: ArticleId, quantite = 1, porteur: ArticleRequis['porteur'] = 'explorateur'): ArticleRequis {
  const [libelle, categorie, unite] = SUPPLIES[id]
  return { id, libelle, categorie, unite, quantite, porteur, gravite: id === 'pochette' ? 'conseillé' : 'bloquant' }
}

/**
 * Barème de portage de la démo : 0,75 L/h + 0 / 0,125 / 0,25 selon la difficulté,
 * + 0,25 L/h dès 35 °C ou si la prévision manque. Réserve de 1 L (2 L avec mule).
 * Arrondi au demi-litre supérieur. Une portion par tranche entamée de 4 h.
 * La mule porte les vivres et l’énergie ; l’explorateur garde son eau et ses secours.
 */
export function paquetageRequis(trip: Sortie): readonly ArticleRequis[] {
  if (!Number.isFinite(trip.dureeHeures) || trip.dureeHeures <= 0) throw new RangeError('Durée de sortie invalide.')
  if (trip.temperatureMax !== undefined && !Number.isFinite(trip.temperatureMax)) throw new RangeError('Température invalide.')
  const withMule = trip.mode === 'avec la mule'
  const carrier = withMule ? 'mule' : 'explorateur'
  const heat = (trip.temperatureMax ?? 35) >= 35 ? 0.25 : 0
  const effort = { facile: 0, moyenne: 0.125, difficile: 0.25 }[trip.difficulte]
  const water = trip.dureeHeures * (0.75 + effort + heat) + (withMule ? 2 : 1)
  const hours = requiredHours(trip)
  const supplies = [
    article('eau', Math.ceil(water * 2) / 2),
    article('rations', Math.ceil(trip.dureeHeures / 4), carrier),
    ...DEVICES.map(device => article(device.id)),
    article('balise', Math.ceil(hours / BEACON_HOURS)),
    article('secours'), article('couverture'), article('pochette', 1, carrier),
  ]
  const nominalWh = DEVICES.reduce((sum, device) => sum + Math.max(0, hours - device.hours) * device.watts, 0)
  if (nominalWh > 0) supplies.push(article('batterie', Math.ceil(nominalWh / nominalBankWh), carrier))
  return supplies
}

function quantity(stock: StockArticle | undefined, id: ArticleId): number {
  const value = stock?.quantite ?? 0
  if (!Number.isFinite(value) || value <= 0 || (id !== 'eau' && !Number.isInteger(value))) return 0
  return value
}

function remainingHours(stock: StockArticle): number | undefined {
  const { chargePourcent: charge, autonomiePleineHeures: hours } = stock
  if (charge === undefined || !Number.isFinite(charge) || charge < 0 || charge > 100) return undefined
  if (hours === undefined || !Number.isFinite(hours) || hours <= 0) return undefined
  return (charge / 100) * hours
}

export function verifierPaquetage(trip: Sortie, inventory: Inventaire): VerificationPaquetage {
  const requirements = paquetageRequis(trip)
  const manques: Manque[] = []
  function checkQuantity(item: ArticleRequis) {
    const count = quantity(inventory[item.id], item.id)
    if (count < item.quantite) {
      manques.push({
        articleId: item.id, motif: count ? 'quantité' : 'absent', gravite: item.gravite,
        message: count ? `${item.libelle} : quantité requise ${item.quantite} (${item.unite}).` : `${item.libelle} à emporter.`,
      })
    }
  }
  for (const item of requirements) {
    if (item.id !== 'batterie') checkQuantity(item.id === 'balise' ? article('balise') : item)
  }

  const hours = requiredHours(trip)
  const beaconCount = quantity(inventory.balise, 'balise')
  if (inventory.balise && beaconCount > 0 && beaconCount * (remainingHours(inventory.balise) ?? 0) < hours) {
    manques.push({ articleId: 'balise', motif: 'autonomie', gravite: 'bloquant', message: 'Balises de détresse : autonomie cumulée insuffisante.' })
  }
  const deficits: { id: ArticleId; watts: number; hours: number; cable: boolean; discharged: boolean }[] = []
  for (const device of DEVICES) {
    const stock = inventory[device.id]
    if (!stock || !quantity(stock, device.id)) continue
    const available = remainingHours(stock)
    if (available === undefined) {
      manques.push({ articleId: device.id, motif: 'autonomie', gravite: 'bloquant', message: `${SUPPLIES[device.id][0]} : vérifier la charge et l’autonomie.` })
    } else if (available < hours) {
      deficits.push({
        id: device.id, watts: device.watts, hours: hours - available,
        cable: stock.cableCompatible === true, discharged: available === 0,
      })
    }
  }

  // Tous les appareils puisent dans la même réserve. Pour plusieurs batteries
  // déclarées sur une ligne, renseigner la charge et l’autonomie minimales par unité.
  const neededWh = deficits.reduce((sum, device) => sum + device.hours * device.watts, 0)
  const bankCount = quantity(inventory.batterie, 'batterie')
  const bankHours = inventory.batterie ? remainingHours(inventory.batterie) : undefined
  // Batteries identiques en parallèle, débit partageable entre les appareils câblés.
  // En répartissant le déficit de chaque appareil uniformément sur la sortie,
  // sa charge décroît jusqu’au retour sans s’épuiser avant. Cette répartition
  // est possible si la somme des déficits tient dans l’énergie livrable à temps.
  const availableWh = bankCount * Math.min(bankHours ?? 0, hours) * BANK_WATTS * EFFICIENCY
  // Tolérance limitée à l’erreur d’arrondi des sommes flottantes.
  const energyCovered = availableWh + 1e-9 >= neededWh
  if (neededWh > 0) {
    checkQuantity(article('batterie'))
    if (bankCount > 0 && !energyCovered) {
      manques.push({ articleId: 'batterie', motif: 'autonomie', gravite: 'bloquant', message: 'Batterie externe : recharge insuffisante avant le retour.' })
    }
  }
  for (const device of deficits) {
    const label = SUPPLIES[device.id][0]
    const covered = !device.discharged && device.cable && energyCovered
    manques.push({
      articleId: device.id, motif: 'autonomie', gravite: covered ? 'conseillé' : 'bloquant',
      message: covered ? `${label} : prévoir une recharge en sortie.` : `${label} : autonomie insuffisante.`,
    })
    if (!device.cable) {
      manques.push({ articleId: device.id, motif: 'connectique', gravite: 'bloquant', message: `${label} : prendre le câble compatible.` })
    }
  }
  manques.sort((a, b) => Number(a.gravite === 'conseillé') - Number(b.gravite === 'conseillé'))
  return { pret: manques.every(item => item.gravite === 'conseillé'), manques }
}
